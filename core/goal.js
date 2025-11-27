// core/goal.js
let goalText = `
Your goal is to explore the screen safely.
Avoid destructive actions.
If unsure, prefer "wait".
`.trim();

/**
 * Set the current high-level goal for the agent.
 */
function setGoal(text) {
    goalText = (text || '').trim() || goalText;
}

/**
 * Get the current high-level goal.
 */
function getGoal() {
    return goalText;
}

module.exports = { setGoal, getGoal };
