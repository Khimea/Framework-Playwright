const path = require('path');
const fs = require('fs');
const session = require('./session');

const recordVideo = process.env.VIDEO === 'true';
const screenshotEnabled = process.env.SCREENSHOT === 'true';

/** @param {any} scenario */
const getNameFile = async (scenario) => {
    const { name: scenarioName } = scenario.pickle;
    const status = scenario.result ? scenario.result.status : '';
    // Windows no permite estos caracteres en nombres de archivo
    const safeName = scenarioName.replace(/[:\\/*?"<>|]/g, '-');
    // El pid evita que dos ejecuciones en paralelo (otro dispositivo, otro proceso) se pisen
    // los archivos cuando coinciden en el mismo segundo.
    return `${getDate()}_p${process.pid}_${status}_${safeName}`;
};

const getDate = () => {
    const date = new Date();
    const dia = `${date.getDate()}-${date.getMonth() + 1}-${date.getFullYear()}`;
    const hora = `${date.getHours()}h${date.getMinutes()}m${date.getSeconds()}s`;
    return `${dia}_${hora}`;
};

/**
 * Toma screenshot. Si force=true, lo toma siempre (usar para fallos).
 * Si force=false, respeta el flag SCREENSHOT del entorno.
 * @param {any} world
 * @param {string} nameFile
 * @param {boolean} [force]
 */
const takeScreenshot = async (world, nameFile, force = false) => {
    if (!force && !screenshotEnabled) return;
    try {
        const dir = path.resolve(__dirname, '../output/screenshots');
        await fs.promises.mkdir(dir, { recursive: true });

        const imagePath = path.join(dir, `${nameFile}.png`);
        const image = await session.getPage().screenshot();
        await fs.promises.writeFile(imagePath, image);
        attachFile(world, imagePath, 'image/png');
    } catch (error) {
        console.error('Error taking screenshot:', error);
    }
};

/**
 * @param {any} world
 * @param {string} nameFile
 */
const saveVideo = async (world, nameFile) => {
    if (!recordVideo) return;
    try {
        const dir = path.resolve(__dirname, '../output/videos');
        await fs.promises.mkdir(dir, { recursive: true });

        const videoPath = path.join(dir, `${nameFile}.webm`);
        const video = session.getPage().video();
        if (!video) return;
        const tempPath = await video.path();
        await fs.promises.rename(tempPath, videoPath);
        attachFile(world, videoPath, 'video/webm');
    } catch (error) {
        console.error('Error saving video:', error);
    }
};

/**
 * Detiene tracing. Si el escenario fall, guarda el archivo .zip.
 * Si pas, descarta el trace para no llenar disco.
 * @param {any} world
 * @param {string} nameFile
 * @param {boolean} failed
 */
const stopTracing = async (world, nameFile, failed) => {
    if (process.env.TRACE !== 'true' || !session.peekContext()) return;
    try {
        if (failed) {
            const dir = path.resolve(__dirname, '../output/traces');
            await fs.promises.mkdir(dir, { recursive: true });
            const tracePath = path.join(dir, `${nameFile}.zip`);
            await session.getContext().tracing.stop({ path: tracePath });
            attachFile(world, tracePath, 'application/zip');
        } else {
            await session.getContext().tracing.stop();
        }
    } catch (error) {
        console.error('Error stopping trace:', error);
    }
};

/**
 * @param {any} world
 * @param {string} filePath
 * @param {string} mediaType
 */
const attachFile = (world, filePath, mediaType) => {
    if (fs.existsSync(filePath)) {
        world.attach(fs.readFileSync(filePath), {
            mediaType,
            fileName: path.basename(filePath),
        });
    }
};

module.exports = {
    getNameFile,
    getDate,
    takeScreenshot,
    saveVideo,
    stopTracing,
};
