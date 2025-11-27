// server.js
// Entry point for the Windows AI Operator

const dotenv = require('dotenv');
dotenv.config();

const express = require('express');

const config = require('./core/config.js');
const logger = require('./core/logger.js');
const { SafetyManager } = require('./core/safety.js');
const { SkillManager } = require('./core/memory.js');
const { Agent } = require('./core/agent.js');
const { setGoal } = require('./core/goal.js');



async function main() {
    logger.info('Booting Windows AI Operator...');
    logger.info(
        `Workspace: x=${config.workspace.x}, y=${config.workspace.y}, width=${config.workspace.width}, height=${config.workspace.height}`
    );

    const safetyManager = new SafetyManager(config);
    const skillManager = new SkillManager(config);


    // --- Simple Goal UI Server ---
    const app = express();
    app.use(express.urlencoded({ extended: false }));
    app.use(express.json());

    app.get('/', (req, res) => {
        res.send(`
<!DOCTYPE html>
<html>
<head>
  <meta charset="utf-8" />
  <title>AI Desktop Agent Control</title>
</head>
<body>
  <h1>AI Desktop Agent Control</h1>
  <p>Set the agent's current goal / instruction:</p>
  <form id="goal-form">
    <textarea id="goal" rows="6" cols="80"
placeholder="Example: Open Notepad, type 'HELLO TIMOTHY', then stop."></textarea>
    <br/>
    <button type="submit">Set Goal</button>
  </form>
  <p id="status"></p>

  <script>
    document.getElementById('goal-form').addEventListener('submit', async (e) => {
      e.preventDefault();
      const goal = document.getElementById('goal').value;
      const res = await fetch('/goal', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ goal })
      });
      if (res.ok) {
        document.getElementById('status').textContent = 'Goal updated.';
      } else {
        document.getElementById('status').textContent = 'Failed to update goal.';
      }
    });
  </script>
</body>
</html>
        `);
    });

    app.post('/goal', (req, res) => {
        const goal = req.body.goal || '';
        setGoal(goal);
        logger.info('Updated agent goal:', goal);
        res.json({ ok: true });
    });

    const uiPort = process.env.UI_PORT || 4000;
    app.listen(uiPort, () => {
        logger.info(`Goal UI listening at http://localhost:${uiPort}`);
    });
    // --- End Goal UI setup ---

    await safetyManager.initKillSwitch();

    const agent = new Agent({
        config,
        safetyManager,
        skillManager
    });

    process.on('SIGINT', () => {
        logger.warn('Received SIGINT, shutting down...');
        safetyManager.kill('SIGINT');
    });

    process.on('SIGTERM', () => {
        logger.warn('Received SIGTERM, shutting down...');
        safetyManager.kill('SIGTERM');
    });

    try {
        await agent.run();
    } catch (err) {
        logger.error('Fatal error in agent.run():', err);
    } finally {
        await safetyManager.shutdown();
        logger.info('Agent stopped.');
    }
}

main().catch((err) => {
    console.error('Unhandled error in main():', err);
});
