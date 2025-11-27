// core/memory.js
const logger = require('./logger.js');

/**
 * Short-term memory of recent actions, plus skill management.
 */
class SkillManager {
    constructor(config) {
        this.config = config;
        this.actionHistory = [];
    }

    addActionToHistory(action) {
        this.actionHistory.push({
            ...action,
            timestamp: new Date().toISOString()
        });
        if (this.actionHistory.length > this.config.memory.actionHistoryLength) {
            this.actionHistory.shift();
        }
    }

    getActionHistorySummary() {
        return this.actionHistory.map((a) => ({
            action: a.action,
            reason: a.reason,
            time: a.timestamp
        }));
    }

    async loadSkill(skillName) {
        try {
            const skillModule = require(`../skills/${skillName}.js`);
            const skill =
                skillModule.default || skillModule.skill || skillModule;

            if (!skill || !Array.isArray(skill.steps)) {
                throw new Error(`Skill "${skillName}" has no steps array.`);
            }
            return skill;
        } catch (err) {
            logger.error(`Failed to load skill "${skillName}":`, err);
            throw err;
        }
    }

    async runSkill(skillName, controller, safetyManager, simulationMode) {
        const skill = await this.loadSkill(skillName);
        logger.info(`Running skill "${skillName}": ${skill.description}`);

        for (const step of skill.steps) {
            if (safetyManager.isKilled() || safetyManager.isInPanic()) {
                logger.warn('Skill execution aborted because of safety state.');
                break;
            }

            const action = { ...step, reason: step.reason || `Skill step` };
            if (!safetyManager.canExecuteAction()) {
                logger.warn(
                    `Skill step blocked by safety constraints: ${JSON.stringify(
                        step
                    )}`
                );
                await controller.wait(200);
                continue;
            }

            await executeSkillStep(action, controller, simulationMode);
            safetyManager.recordAction();
            this.addActionToHistory(action);
        }

        logger.info(`Skill "${skillName}" execution completed.`);
    }
}

async function executeSkillStep(action, controller, simulationMode) {
    switch (action.action) {
        case 'mouse_move':
            await controller.moveMouse(action.x, action.y, simulationMode);
            break;
        case 'mouse_click':
            await controller.click(action.x, action.y, simulationMode);
            break;
        case 'mouse_drag':
            await controller.drag(
                action.x1,
                action.y1,
                action.x2,
                action.y2,
                simulationMode
            );
            break;
        case 'type_text':
            await controller.typeText(action.text, simulationMode);
            break;
        case 'press_key':
            if (action.keys && action.keys.length) {
                await controller.pressKeyCombo(action.keys, simulationMode);
            } else if (action.key) {
                await controller.pressKeySingle(action.key, simulationMode);
            }
            break;
        case 'wait':
            await controller.wait(action.ms);
            break;
        default:
            logger.warn(`Unknown skill step action: ${action.action}`);
            break;
    }
}

module.exports = { SkillManager };
