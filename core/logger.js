// core/logger.js
const fs = require('fs');
const path = require('path');

const logDir = './logs';
if (!fs.existsSync(logDir)) {
    fs.mkdirSync(logDir, { recursive: true });
}

const logFile = path.join(
    logDir,
    `windows-ai-operator-${new Date().toISOString().replace(/[:.]/g, '-')}.log`
);

function formatArg(a) {
    if (a instanceof Error) {
        return `${a.message}\n${a.stack}`;
    }
    if (typeof a === 'string') return a;
    try {
        return JSON.stringify(a);
    } catch {
        return String(a);
    }
}

function writeToFile(level, message) {
    const line = `[${new Date().toISOString()}] [${level}] ${message}\n`;
    fs.appendFile(logFile, line, (err) => {
        if (err) {
            console.error('Error writing log file:', err);
        }
    });
}

const logger = {
    info: (...args) => {
        const msg = args.map(formatArg).join(' ');
        console.log('[INFO]', msg);
        writeToFile('INFO', msg);
    },
    warn: (...args) => {
        const msg = args.map(formatArg).join(' ');
        console.warn('[WARN]', msg);
        writeToFile('WARN', msg);
    },
    error: (...args) => {
        const msg = args.map(formatArg).join(' ');
        console.error('[ERROR]', msg);
        writeToFile('ERROR', msg);
    },
    debug: (...args) => {
        const msg = args.map(formatArg).join(' ');
        if (process.env.LOG_LEVEL === 'debug') {
            console.debug('[DEBUG]', msg);
        }
        writeToFile('DEBUG', msg);
    }
};

module.exports = logger;
