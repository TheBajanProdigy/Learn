// core/safety.js
const iohook = require('@tkomde/iohook');
const logger = require('./logger.js');

class SafetyManager {
    constructor(config) {
        this.config = config;
        this.killed = false;
        this.killReason = null;
        this.actionTimestamps = [];
        this.lastActionTime = 0;
        this.panic = false;
        this.watchdogTimer = null;
    }

    async initKillSwitch() {
        const hk = this.config.safety.killHotkey;
        if (!hk) return;

        iohook.on('keydown', (event) => {
            const isCtrl = hk.ctrl ? event.ctrlKey : true;
            const isShift = hk.shift ? event.shiftKey : true;
            const isKey = event.keycode === hk.keyCode;
            if (isCtrl && isShift && isKey) {
                this.kill('Kill hotkey pressed');
            }
        });

        iohook.start();

        this.watchdogTimer = setInterval(() => {
            const now = Date.now();
            const delta = now - (this.lastActionTime || now);
            if (delta > this.config.safety.watchdogThresholdMs && !this.killed) {
                logger.warn(
                    `Watchdog: No action for ${delta}ms - system idle but not killed.`
                );
            }
        }, 5000);

        logger.info('SafetyManager: Kill switch and watchdog initialized.');
    }

    recordLoopHeartbeat() {
        this.lastActionTime = Date.now();
    }

    canExecuteAction() {
        if (this.killed) return false;
        if (this.panic) return false;

        const now = Date.now();
        const minDelay = this.config.control.minDelayBetweenActionsMs;
        if (now - this.lastActionTime < minDelay) {
            logger.warn(
                `Action blocked: min delay ${minDelay}ms not satisfied.`
            );
            return false;
        }

        const oneMinuteAgo = now - 60000;
        this.actionTimestamps = this.actionTimestamps.filter(
            (t) => t > oneMinuteAgo
        );
        if (
            this.actionTimestamps.length >=
            this.config.control.maxActionsPerMinute
        ) {
            logger.warn('Action blocked: max actions per minute exceeded.');
            return false;
        }

        return true;
    }

    recordAction() {
        const now = Date.now();
        this.lastActionTime = now;
        this.actionTimestamps.push(now);
    }

    enterPanic(reason) {
        this.panic = true;
        logger.error(`PANIC STATE ENTERED: ${reason}`);
    }

    kill(reason) {
        if (this.killed) return;
        this.killed = true;
        this.killReason = reason || 'Unknown';
        logger.error(`KILL SWITCH ACTIVATED: ${this.killReason}`);
    }

    isKilled() {
        return this.killed;
    }

    isInPanic() {
        return this.panic;
    }

    async shutdown() {
        try {
            iohook.stop();
        } catch (e) {
            // ignore
        }
        if (this.watchdogTimer) {
            clearInterval(this.watchdogTimer);
        }
    }
}

module.exports = { SafetyManager };
