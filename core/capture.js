// core/capture.js
const { screen, Region } = require('@nut-tree-fork/nut-js');
const sharp = require('sharp');

const logger = require('./logger.js');
const config = require('./config.js');

let highlighted = false;

async function captureWorkspace() {
    const ws = config.workspace;

    try {
        // Always use the configured raw values
        const x = ws.x;
        const y = ws.y;
        const width = ws.width;
        const height = ws.height;

        const region = new Region(x, y, width, height);

        if (!highlighted) {
            await screen.highlight(region, 1200);
            logger.info(`Workspace: ${width}x${height} (highlighted once)`);
            highlighted = true;
        }

        // ?? Nut-js grabs EXACT coordinates on screen, regardless of scaling.
        const image = await screen.grabRegion(region);

        const rgb = await image.toRGB();
        const png = await sharp(rgb.data, {
            raw: {
                width: rgb.width,
                height: rgb.height,
                channels: rgb.channels
            }
        }).png().toBuffer();

        return png;
    } catch (err) {
        logger.error("Capture failed:", err);
        throw err;
    }
}

module.exports = { captureWorkspace };
