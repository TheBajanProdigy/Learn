// core/cursor.js
// Simple cursor detection via template matching on PNG screenshots.
//
// Requirements:
// - Put one or more PNG templates in ./cursors (e.g. "arrow.png").
// - Each template should be a small crop around the cursor (24x24–80x80).
//
// This module will:
// - Load templates at startup
// - For each screenshot, slide templates across the image
// - Find the best match and return its center (x, y) in workspace coordinates.

const fs = require('fs');
const path = require('path');
const sharp = require('sharp');
const logger = require('./logger.js');

let templates = [];
let templatesLoaded = false;

async function loadCursorTemplates() {
    if (templatesLoaded) return;
    templatesLoaded = true;

    const dir = path.join(__dirname, '..', 'cursors');
    if (!fs.existsSync(dir)) {
        logger.warn(
            `Cursor templates directory not found: ${dir}. ` +
            `Cursor detection will be disabled until you add templates.`
        );
        return;
    }

    const files = fs
        .readdirSync(dir)
        .filter((f) => f.toLowerCase().endsWith('.png'));

    if (!files.length) {
        logger.warn(
            `No PNG templates found in ${dir}. ` +
            `Add e.g. "arrow.png" (tight crop of your cursor).`
        );
        return;
    }

    for (const file of files) {
        const fullPath = path.join(dir, file);
        try {
            const { data, info } = await sharp(fullPath)
                .ensureAlpha()
                .raw()
                .toBuffer({ resolveWithObject: true });

            templates.push({
                name: file,
                width: info.width,
                height: info.height,
                channels: info.channels,
                data
            });

            logger.info(
                `Loaded cursor template "${file}" (${info.width}x${info.height})`
            );
        } catch (err) {
            logger.error(`Failed to load cursor template "${file}":`, err);
        }
    }

    if (!templates.length) {
        logger.warn(
            'No valid cursor templates loaded; cursor detection will be inactive.'
        );
    }
}

// Helper: compute normalized mean absolute difference (lower = better)
function matchTemplate(
    imgData,
    imgW,
    imgH,
    tmplData,
    tmplW,
    tmplH,
    channels,
    step
) {
    let bestScore = Infinity;
    let bestX = -1;
    let bestY = -1;

    const maxX = imgW - tmplW;
    const maxY = imgH - tmplH;
    if (maxX < 0 || maxY < 0) {
        return { x: -1, y: -1, score: Infinity };
    }

    const tmplSize = tmplW * tmplH * channels;

    for (let y = 0; y <= maxY; y += step) {
        for (let x = 0; x <= maxX; x += step) {
            let diffSum = 0;

            // Compare template block to image block
            for (let ty = 0; ty < tmplH; ty++) {
                const imgRowStart =
                    ((y + ty) * imgW + x) * channels;
                const tmplRowStart = ty * tmplW * channels;

                for (let tx = 0; tx < tmplW; tx++) {
                    const imgIdx =
                        imgRowStart + tx * channels;
                    const tmplIdx =
                        tmplRowStart + tx * channels;

                    // Compare RGB only, ignore alpha
                    const dr = imgData[imgIdx] - tmplData[tmplIdx];
                    const dg =
                        imgData[imgIdx + 1] - tmplData[tmplIdx + 1];
                    const db =
                        imgData[imgIdx + 2] - tmplData[tmplIdx + 2];

                    diffSum +=
                        Math.abs(dr) + Math.abs(dg) + Math.abs(db);
                }
            }

            const normDiff = diffSum / (tmplSize * 255);
            if (normDiff < bestScore) {
                bestScore = normDiff;
                bestX = x;
                bestY = y;
            }
        }
    }

    return { x: bestX, y: bestY, score: bestScore };
}

/**
 * Detect cursor position in a screenshot buffer (PNG).
 *
 * @param {Buffer} imageBuffer  PNG of the workspace
 * @returns {Promise<{x:number, y:number, score:number, template:string} | null>}
 */
async function findCursorPosition(imageBuffer) {
    await loadCursorTemplates();
    if (!templates.length) return null;

    try {
        // No resize here; use full-resolution screenshot.
        const { data, info } = await sharp(imageBuffer)
            .ensureAlpha()
            .raw()
            .toBuffer({ resolveWithObject: true });

        const imgW = info.width;
        const imgH = info.height;
        const channels = info.channels;

        let bestOverall = {
            x: -1,
            y: -1,
            score: Infinity,
            template: null
        };

        const step = 2; // slide step; 1 = exact, 2 = faster

        for (const tmpl of templates) {
            const { x, y, score } = matchTemplate(
                data,
                imgW,
                imgH,
                tmpl.data,
                tmpl.width,
                tmpl.height,
                channels,
                step
            );

            if (score < bestOverall.score) {
                bestOverall = {
                    x: x + tmpl.width / 2,
                    y: y + tmpl.height / 2,
                    score,
                    template: tmpl.name
                };
            }
        }

        if (bestOverall.score === Infinity || bestOverall.x < 0) {
            return null;
        }

        // Heuristic threshold; tweak if you see lots of false positives.
        if (bestOverall.score > 0.3) {
            return null;
        }

        return bestOverall;
    } catch (err) {
        logger.error('Error during cursor detection:', err);
        return null;
    }
}

module.exports = {
    findCursorPosition
};
