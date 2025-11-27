const logger = require('./logger.js');

/**
 * Allowed actions from the LLM
 */
const ALLOWED_ACTIONS = new Set([
    'mouse_move',
    'mouse_click',
    'mouse_drag',
    'type_text',
    'press_key',
    'wait',
    'run_skill'
]);

/**
 * Validate and normalize an action returned by the LLM
 */
function validateAndNormalizeAction(raw, workspace) {
    if (!raw || typeof raw !== 'object') {
        throw new Error('Action must be an object.');
    }

    const { action, reason } = raw;
    if (!action || typeof action !== 'string') {
        throw new Error('Action must have a string "action" field.');
    }

    if (!ALLOWED_ACTIONS.has(action)) {
        throw new Error(`Action "${action}" is not allowed.`);
    }

    if (!reason || typeof reason !== 'string') {
        throw new Error('Action must have a string "reason" field.');
    }

    const normalized = { action, reason };

    const clamp = (v, min, max) => Math.min(Math.max(v, min), max);
    const w = workspace.width;
    const h = workspace.height;

    if (action === 'mouse_move' || action === 'mouse_click') {
        const x = Number(raw.x);
        const y = Number(raw.y);
        if (!Number.isFinite(x) || !Number.isFinite(y)) {
            throw new Error('mouse_* action requires numeric x and y.');
        }
        normalized.x = clamp(Math.round(x), 0, w - 1);
        normalized.y = clamp(Math.round(y), 0, h - 1);
    }

    if (action === 'mouse_drag') {
        const x1 = Number(raw.x1);
        const y1 = Number(raw.y1);
        const x2 = Number(raw.x2);
        const y2 = Number(raw.y2);
        if (![x1, y1, x2, y2].every(Number.isFinite)) {
            throw new Error('mouse_drag requires numeric x1, y1, x2, y2.');
        }
        normalized.x1 = clamp(Math.round(x1), 0, w - 1);
        normalized.y1 = clamp(Math.round(y1), 0, h - 1);
        normalized.x2 = clamp(Math.round(x2), 0, w - 1);
        normalized.y2 = clamp(Math.round(y2), 0, h - 1);
    }

    if (action === 'type_text') {
        if (typeof raw.text !== 'string') {
            throw new Error('type_text requires a "text" string field.');
        }
        normalized.text = raw.text.slice(0, 1024);
    }

    if (action === 'press_key') {
        const key = typeof raw.key === 'string' ? raw.key : null;
        const combo = Array.isArray(raw.keys) ? raw.keys : null;

        if (!key && !combo) {
            throw new Error('press_key requires either "key" or "keys".');
        }

        if (combo) {
            normalized.keys = combo.map((k) => String(k).toLowerCase());
        } else {
            normalized.key = key.toLowerCase();
        }
    }

    if (action === 'wait') {
        const ms = Number(raw.ms ?? raw.duration ?? raw.time);
        if (!Number.isFinite(ms) || ms < 0 || ms > 60000) {
            throw new Error('wait requires ms between 0 and 60000.');
        }
        normalized.ms = Math.round(ms);
    }

    if (action === 'run_skill') {
        if (typeof raw.skill_name !== 'string' || !raw.skill_name.trim()) {
            throw new Error('run_skill requires a non-empty "skill_name".');
        }
        normalized.skill_name = raw.skill_name.trim();
    }

    return normalized;
}

/**
 * Parse the raw LLM JSON output
 */
function parseLLMResponseToAction(content, workspace) {
    try {
        const text =
            typeof content === 'string'
                ? content
                : JSON.stringify(content);

        const trimmed = text.trim();

        // Strip ```json fences if the model returns them
        const jsonText = trimmed.startsWith('```')
            ? trimmed.replace(/^```[a-zA-Z]*\n/, '').replace(/```$/, '')
            : trimmed;

        const obj = JSON.parse(jsonText);
        const action = validateAndNormalizeAction(obj, workspace);
        logger.debug('Validated action from LLM:', action);

        return action;
    } catch (err) {
        logger.error('Failed to parse LLM response as valid action:', err);
        throw err;
    }
}

module.exports = {
    ALLOWED_ACTIONS,
    validateAndNormalizeAction,
    parseLLMResponseToAction
};
