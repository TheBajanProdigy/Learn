// core/agent.js
const OpenAI = require('openai');
const { captureWorkspace } = require('./capture.js');
const logger = require('./logger.js');
const { parseLLMResponseToAction } = require('./protocol.js');
const controller = require('./controller.js');
const { getGoal } = require('./goal.js');
const { findCursorPosition } = require('./cursor.js');


class Agent {
    /**
     * @param {{config: any, safetyManager: any, skillManager: any}} deps
     */
    constructor({ config, safetyManager, skillManager }) {
        if (!config.llm.apiKey) {
            throw new Error(
                'OPENAI_API_KEY (or configured API key) is required.'
            );
        }

        this.config = config;
        this.safetyManager = safetyManager;
        this.skillManager = skillManager;

        this.client = new OpenAI({
            apiKey: config.llm.apiKey
        });
    }

    async run() {
        logger.info(
            `Agent started in mode="${this.config.control.mode}", simulation="${this.config.control.simulationMode}"`
        );

        while (!this.safetyManager.isKilled()) {
            this.safetyManager.recordLoopHeartbeat();
            logger.debug('Agent loop tick start');

            try {
                const screenshot = await captureWorkspace();
                logger.debug('Captured screenshot, deciding next action...');
                const action = await this.decideNextAction(screenshot);
                logger.debug('LLM decided action:', action);
                await this.applyAction(action);
            } catch (err) {
                logger.error('Error in main loop:', err);
                this.safetyManager.enterPanic('Error in main loop');
                break;
            }

            await new Promise((resolve) =>
                setTimeout(resolve, this.config.control.loopDelayMs)
            );
        }

        logger.info(
            `Agent main loop exited. Killed=${this.safetyManager.isKilled()}, Panic=${this.safetyManager.isInPanic()}`
        );
    }

    async decideNextAction(screenshotBuffer) {
        const base64Image = screenshotBuffer.toString('base64');
        const historySummary = this.skillManager.getActionHistorySummary();
        const mode = this.config.control.mode;
        const goal = getGoal();

        const systemPrompt = `
You are a low-level Windows operator AI. You are controlling the computer ONLY via:
- a cropped screenshot of your workspace (what you see)
- a short history of past actions
- a strict JSON action protocol

CURRENT GOAL:
${goal || 'No specific goal provided. Explore safely and avoid irreversible actions.'}

You MUST ALWAYS respond with a SINGLE JSON object ONLY, no extra text.
Never explain yourself outside the "reason" field in the JSON.

Workspace coordinates:
- x and y start at (0,0) for the top-left of your workspace.
- x in [0, ${this.config.workspace.width - 1}]
- y in [0, ${this.config.workspace.height - 1}]

Allowed actions (exact "action" values):
- "mouse_move": { "action": "mouse_move", "x": <int>, "y": <int>, "reason": <string> }
- "mouse_click": { "action": "mouse_click", "x": <int>, "y": <int>, "reason": <string> }
- "mouse_drag": { "action": "mouse_drag", "x1": <int>, "y1": <int>, "x2": <int>, "y2": <int>, "reason": <string> }
- "type_text": { "action": "type_text", "text": <string>, "reason": <string> }
- "press_key": { "action": "press_key", "key": <string>, "reason": <string> }
- "press_key" combo: { "action": "press_key", "keys": [<string>, ...], "reason": <string> }
- "wait": { "action": "wait", "ms": <int>, "reason": <string> }
- "run_skill": { "action": "run_skill", "skill_name": <string>, "reason": <string> }

You are currently operating in mode: "${mode}".
If in "training" mode, you behave the same but know that actions may not be executed.
Do NOT change your output format; always output a single JSON object.
        `.trim();

        const userText = JSON.stringify(
            {
                mode,
                history: historySummary
            },
            null,
            2
        );

        const messages = [
            { role: 'system', content: systemPrompt },
            {
                role: 'user',
                content: [
                    {
                        type: 'text',
                        text: userText
                    },
                    {
                        type: 'image_url',
                        image_url: {
                            url: `data:image/png;base64,${base64Image}`
                        }
                    }
                ]
            }
        ];

        const response = await this.client.chat.completions.create({
            model: this.config.llm.model,
            messages,
            temperature: this.config.llm.temperature,
            max_tokens: this.config.llm.maxTokens
        });

        const content =
            (response.choices &&
                response.choices[0] &&
                response.choices[0].message &&
                response.choices[0].message.content) ||
            '{}';

        logger.debug('Raw LLM content:', content);
        const action = parseLLMResponseToAction(
            content,
            this.config.workspace
        );
        return action;
    }

    async applyAction(action) {
        if (this.safetyManager.isKilled()) {
            logger.warn('applyAction called but system is killed.');
            return;
        }

        if (!this.safetyManager.canExecuteAction()) {
            logger.warn(
                'Action rejected by safety manager:',
                JSON.stringify(action)
            );
            return;
        }

        logger.info(`Applying action: ${JSON.stringify(action)}`);

        try {
            let needsCursorCheck = false;
            let targetX = null;
            let targetY = null;

            switch (action.action) {
                case 'mouse_move':
                    needsCursorCheck = true;
                    targetX = action.x;
                    targetY = action.y;
                    await controller.moveMouse(
                        action.x,
                        action.y,
                        this.config.control.simulationMode
                    );
                    break;
                case 'mouse_click':
                    needsCursorCheck = true;
                    targetX = action.x;
                    targetY = action.y;
                    await controller.click(
                        action.x,
                        action.y,
                        this.config.control.simulationMode
                    );
                    break;
                case 'mouse_drag':
                    // For drag we could later check both start & end
                    await controller.drag(
                        action.x1,
                        action.y1,
                        action.x2,
                        action.y2,
                        this.config.control.simulationMode
                    );
                    break;
                // ... rest unchanged ...
            }

            // ?? After move/click, capture a new screenshot and detect cursor
            if (needsCursorCheck && !this.config.control.simulationMode) {
                // brief delay so cursor has time to update onscreen
                await controller.wait(100);

                try {
                    const verifyShot = await captureWorkspace();
                    const cursor = await findCursorPosition(verifyShot);
                    if (cursor) {
                        logger.info(
                            `Cursor detected at (${Math.round(
                                cursor.x
                            )},${Math.round(cursor.y)}) ` +
                            `score=${cursor.score.toFixed(
                                3
                            )}, template=${cursor.template}`
                        );

                        if (targetX !== null && targetY !== null) {
                            const dx = cursor.x - targetX;
                            const dy = cursor.y - targetY;
                            logger.info(
                                `Cursor offset from target: dx=${dx.toFixed(
                                    1
                                )}, dy=${dy.toFixed(1)}`
                            );
                        }
                    } else {
                        logger.warn('Cursor not detected in verification shot.');
                    }
                } catch (e) {
                    logger.error('Error during cursor verification:', e);
                }
            }

            this.safetyManager.recordAction();
            this.skillManager.addActionToHistory(action);
        } catch (err) {
            logger.error('Error applying action:', err);
            this.safetyManager.enterPanic(
                `Error applying action: ${err.message}`
            );
        }
    }

}

module.exports = { Agent };
