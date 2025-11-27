const config = {
    workspace: {
        x: 0,
        y: 0,
        width: 1920,
        height: 1200
    },
    llm: {
        provider: 'openai',
        model: process.env.VISION_MODEL || 'gpt-4.1-mini',
        apiKey: process.env.OPENAI_API_KEY,
        temperature: 0.1,
        maxTokens: 512
    },
    control: {
        mode: process.env.AGENT_MODE || 'training',
        loopDelayMs: 800,
        simulationMode: process.env.SIMULATION_MODE === 'true',
        maxActionsPerMinute: 60,
        minDelayBetweenActionsMs: 200
    },
    logging: {
        logDir: './logs',
        level: process.env.LOG_LEVEL || 'info'
    },
    safety: {
        killHotkey: {
            ctrl: true,
            shift: true,
            keyCode: 123
        },
        watchdogThresholdMs: 10000
    },
    memory: {
        actionHistoryLength: 10
    }
};

module.exports = config;
