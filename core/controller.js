const {
    mouse,
    keyboard,
    Button,
    Key,
    straightTo
} = require('@nut-tree-fork/nut-js');

const logger = require('./logger.js');
const config = require('./config.js');

mouse.config.mouseSpeed = 1000;

const keyMap = {
    ctrl: Key.LeftControl,
    control: Key.LeftControl,
    shift: Key.LeftShift,
    alt: Key.LeftAlt,
    enter: Key.Enter,
    return: Key.Enter,
    tab: Key.Tab,
    esc: Key.Escape,
    escape: Key.Escape,
    win: Key.LeftSuper,
    meta: Key.LeftSuper,
    space: Key.Space,
    'arrow-up': Key.Up,
    'arrow-down': Key.Down,
    'arrow-left': Key.Left,
    'arrow-right': Key.Right,
    f1: Key.F1,
    f2: Key.F2,
    f3: Key.F3,
    f4: Key.F4,
    f5: Key.F5,
    f6: Key.F6,
    f7: Key.F7,
    f8: Key.F8,
    f9: Key.F9,
    f10: Key.F10,
    f11: Key.F11,
    f12: Key.F12,
    s: Key.S,
    n: Key.N
};

/**
 * Map workspace-local coords to global screen coords.
 */
function toScreenCoords(localX, localY) {
    const { workspace } = config;
    return {
        x: workspace.x + localX,
        y: workspace.y + localY
    };
}

async function simulateOr(fn, description, simulationMode) {
    if (simulationMode) {
        logger.info(`[SIMULATION] ${description}`);
        return;
    }
    logger.info(`[EXECUTE] ${description}`);
    await fn();
}

const controller = {
    async moveMouse(x, y, simulationMode = false) {
        const { x: sx, y: sy } = toScreenCoords(x, y);
        await simulateOr(
            () => mouse.move(straightTo({ x: sx, y: sy })),
            `mouse_move to (${sx},${sy})`,
            simulationMode
        );
    },

    async click(x, y, simulationMode = false) {
        const { x: sx, y: sy } = toScreenCoords(x, y);
        await simulateOr(
            async () => {
                await mouse.move(straightTo({ x: sx, y: sy }));
                await mouse.click(Button.LEFT);
            },
            `mouse_click at (${sx},${sy})`,
            simulationMode
        );
    },

    async drag(x1, y1, x2, y2, simulationMode = false) {
        const start = toScreenCoords(x1, y1);
        const end = toScreenCoords(x2, y2);

        await simulateOr(
            async () => {
                await mouse.move(straightTo(start));
                await mouse.pressButton(Button.LEFT);
                await mouse.move(straightTo(end));
                await mouse.releaseButton(Button.LEFT);
            },
            `mouse_drag from (${start.x},${start.y}) to (${end.x},${end.y})`,
            simulationMode
        );
    },

    async typeText(text, simulationMode = false) {
        await simulateOr(
            () => keyboard.type(text),
            `type_text "${text}"`,
            simulationMode
        );
    },

    async pressKeySingle(keyStr, simulationMode = false) {
        const key = keyMap[keyStr.toLowerCase()] || null;
        if (!key) {
            logger.warn(`Unknown key "${keyStr}" - ignoring.`);
            return;
        }
        await simulateOr(
            async () => {
                await keyboard.pressKey(key);
                await keyboard.releaseKey(key);
            },
            `press_key "${keyStr}"`,
            simulationMode
        );
    },

    async pressKeyCombo(keysArray, simulationMode = false) {
        const keyObjs = keysArray
            .map((k) => keyMap[k.toLowerCase()])
            .filter(Boolean);

        if (!keyObjs.length) {
            logger.warn(`No valid keys in combo: ${keysArray.join('+')}`);
            return;
        }

        await simulateOr(
            async () => {
                await keyboard.pressKey(...keyObjs);
                await keyboard.releaseKey(...keyObjs);
            },
            `press_key combo "${keysArray.join('+')}"`,
            simulationMode
        );
    },

    async wait(ms) {
        logger.info(`wait ${ms}ms`);
        await new Promise((resolve) => setTimeout(resolve, ms));
    }
};

module.exports = controller;
