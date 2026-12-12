/**
 * Regresión visual con comparación de imágenes propia (pixelmatch + pngjs).
 * `expect(page).toHaveScreenshot` solo existe dentro del runner de @playwright/test,
 * así que acá se replica lo esencial: baseline por proyecto, máscaras y diff.
 *
 * Config (se lee en cada llamada, no al importar):
 *   UPDATE_BASELINES=true     crea o reescribe las baselines en vez de comparar
 *   VISUAL_MAX_DIFF_RATIO     fracción de píxeles que pueden diferir (default 0.01 = 1%)
 *
 * Las baselines viven en visual/baselines/<nombre>-<proyecto>.png y se versionan en git.
 * <proyecto> = navegador o dispositivo + viewport, para que una baseline no se use en otro.
 * En un fallo, diff/actual quedan en output/visual/<nombre>-<proyecto>/ (ignorado por git).
 */
const fs = require('node:fs');
const path = require('node:path');
const { PNG } = require('pngjs');
const pixelmatch = require('pixelmatch');
const { resolveTarget } = require('./browser.Config');

const ROOT = path.resolve(__dirname, '..');
const BASELINES_DIR = path.join(ROOT, 'visual', 'baselines');
const OUTPUT_DIR = path.join(ROOT, 'output', 'visual');
const NAME_PATTERN = /^[a-z0-9_-]+$/i;
const DEFAULT_THRESHOLD = 0.1;
const DEFAULT_MAX_DIFF_RATIO = 0.01;
const IDLE_TIMEOUT_MS = 2_000;
const IMAGES_TIMEOUT_MS = 8_000;
const READY_TIMEOUT_MS = 15_000;

/**
 * Valida el nombre de la captura (evita path traversal).
 * @param {string} name
 */
const assertValidName = (name) => {
    if (typeof name !== 'string' || !NAME_PATTERN.test(name)) {
        throw new Error(
            `Nombre de captura inválido: "${name}". Usá solo letras, números, "-" y "_".`
        );
    }
};

/**
 * Lee VISUAL_MAX_DIFF_RATIO; un valor inválido cae al default.
 * @param {NodeJS.ProcessEnv} [env]
 */
const readMaxDiffRatio = (env = process.env) => {
    const raw = env.VISUAL_MAX_DIFF_RATIO;
    if (raw === undefined || raw.trim() === '') return DEFAULT_MAX_DIFF_RATIO;
    const value = Number(raw);
    return Number.isFinite(value) && value >= 0 && value <= 1 ? value : DEFAULT_MAX_DIFF_RATIO;
};

/** @param {NodeJS.ProcessEnv} [env] */
const isUpdateMode = (env = process.env) => env.UPDATE_BASELINES === 'true';

/**
 * Identificador del proyecto: navegador o dispositivo + viewport (ej. chromium-1280x720).
 * Reutiliza resolveTarget para no duplicar la lógica de DEVICE / BROWSER_TYPE / VIEWPORT.
 */
const projectId = () => {
    const { label, contextOptions } = resolveTarget();
    const viewport = contextOptions.viewport;
    const size = viewport ? `${viewport.width}x${viewport.height}` : 'default';
    return `${label}-${size}`.replace(/[^a-z0-9_-]+/gi, '_');
};

/**
 * Compara dos PNG (buffers). No toca disco.
 * @param {Buffer} baselineBuf
 * @param {Buffer} actualBuf
 * @param {{ threshold?: number, maxDiffRatio?: number }} [options]
 * @returns {{ match: boolean, sizeMismatch: boolean, diffPixels: number, totalPixels: number,
 *   ratio: number, diffPng: Buffer | null, baseline: { width: number, height: number },
 *   actual: { width: number, height: number } }}
 */
const compareImages = (baselineBuf, actualBuf, options = {}) => {
    const { threshold = DEFAULT_THRESHOLD, maxDiffRatio = readMaxDiffRatio() } = options;
    const baseline = PNG.sync.read(baselineBuf);
    const actual = PNG.sync.read(actualBuf);
    const sizes = {
        baseline: { width: baseline.width, height: baseline.height },
        actual: { width: actual.width, height: actual.height },
    };
    if (baseline.width !== actual.width || baseline.height !== actual.height) {
        return {
            match: false,
            sizeMismatch: true,
            diffPixels: 0,
            totalPixels: 0,
            ratio: 1,
            diffPng: null,
            ...sizes,
        };
    }
    const { width, height } = baseline;
    const diff = new PNG({ width, height });
    const diffPixels = pixelmatch(baseline.data, actual.data, diff.data, width, height, {
        threshold,
    });
    const totalPixels = width * height;
    const ratio = totalPixels === 0 ? 0 : diffPixels / totalPixels;
    return {
        match: ratio <= maxDiffRatio,
        sizeMismatch: false,
        diffPixels,
        totalPixels,
        ratio,
        diffPng: PNG.sync.write(diff),
        ...sizes,
    };
};

/**
 * Adjunta una imagen a Allure sin romper el step si no hay runtime.
 * @param {string} title
 * @param {Buffer} content
 */
const attachImage = async (title, content) => {
    try {
        const allure = require('allure-js-commons');
        await allure.attachment(title, content, { contentType: 'image/png', fileExtension: 'png' });
    } catch {
        // Sin runtime de Allure (p. ej. tests unitarios): no es motivo para fallar.
    }
};

/**
 * Espera lo justo antes de capturar, con timeouts explícitos: networkidle acotado (los
 * anuncios y terceros de Demoblaze nunca lo dejan llegar al 100%) y que todas las imágenes
 * estén completas.
 * @param {import('@playwright/test').Page} page
 * @param {import('@playwright/test').Locator[]} [ready] elementos que deben estar visibles
 */
const waitForStablePage = async (page, ready = []) => {
    // El contenido de Demoblaze llega por AJAX: sin esto se captura la página a medio cargar.
    for (const locator of ready) await locator.first().waitFor({ timeout: READY_TIMEOUT_MS });
    await page.waitForLoadState('networkidle', { timeout: IDLE_TIMEOUT_MS }).catch(() => {});
    await page
        .waitForFunction(
            () => {
                const imgs = Array.from(globalThis.document.images);
                return imgs.length > 0 && imgs.every((img) => img.complete);
            },
            null,
            { timeout: IMAGES_TIMEOUT_MS }
        )
        .catch(() => {});
};

/**
 * Captura la página y la compara con su baseline.
 * @param {import('@playwright/test').Page} page
 * @param {string} name nombre lógico de la captura (/^[a-z0-9_-]+$/i)
 * @param {{ mask?: import('@playwright/test').Locator[], ready?: import('@playwright/test').Locator[], threshold?: number,
 *   maxDiffRatio?: number, fullPage?: boolean, baselinesDir?: string, outputDir?: string,
 *   waitStable?: boolean }} [options]
 * @returns {Promise<{ status: 'passed' | 'created' | 'updated', ratio: number, message: string }>}
 */
const compareScreenshot = async (page, name, options = {}) => {
    assertValidName(name);
    const {
        mask = [],
        ready = [],
        threshold = DEFAULT_THRESHOLD,
        fullPage = false,
        baselinesDir = BASELINES_DIR,
        outputDir = OUTPUT_DIR,
        waitStable = true,
    } = options;
    const maxDiffRatio = options.maxDiffRatio ?? readMaxDiffRatio();
    const update = isUpdateMode();
    const id = projectId();
    const baselinePath = path.join(baselinesDir, `${name}-${id}.png`);

    if (waitStable) await waitForStablePage(page, ready);
    const actual = await page.screenshot({
        animations: 'disabled',
        caret: 'hide',
        fullPage,
        mask,
        type: 'png',
    });

    const exists = fs.existsSync(baselinePath);
    if (update || !exists) {
        if (!update) {
            throw new Error(
                `No hay baseline para "${name}" (${path.relative(ROOT, baselinePath)}). ` +
                    'Corré npm run test:visual:update para crearla y revisala antes de commitear.'
            );
        }
        fs.mkdirSync(path.dirname(baselinePath), { recursive: true });
        fs.writeFileSync(baselinePath, actual);
        const status = exists ? 'updated' : 'created';
        const message = `Baseline ${status === 'created' ? 'creada' : 'actualizada'}: ${path.relative(ROOT, baselinePath)}`;
        console.warn(`[visual] ${message}`);
        return { status, ratio: 0, message };
    }

    const baselineBuf = fs.readFileSync(baselinePath);
    const result = compareImages(baselineBuf, actual, { threshold, maxDiffRatio });
    if (result.match) {
        return {
            status: 'passed',
            ratio: result.ratio,
            message: `"${name}" coincide con la baseline (${(result.ratio * 100).toFixed(3)}% de diferencia).`,
        };
    }

    const failDir = path.join(outputDir, `${name}-${id}`);
    fs.mkdirSync(failDir, { recursive: true });
    fs.writeFileSync(path.join(failDir, 'actual.png'), actual);
    if (result.diffPng) fs.writeFileSync(path.join(failDir, 'diff.png'), result.diffPng);
    await attachImage(`Baseline: ${name}`, baselineBuf);
    await attachImage(`Actual: ${name}`, actual);
    if (result.diffPng) await attachImage(`Diff: ${name}`, result.diffPng);

    if (result.sizeMismatch) {
        const { baseline: b, actual: a } = result;
        throw new Error(
            `"${name}" difiere en tamaño: baseline ${b.width}x${b.height}, actual ${a.width}x${a.height}. ` +
                `Si el cambio es intencional, corré npm run test:visual:update. Imágenes en ${path.relative(ROOT, failDir)}`
        );
    }
    throw new Error(
        `"${name}" difiere de la baseline: ${result.diffPixels} píxeles (` +
            `${(result.ratio * 100).toFixed(3)}%, máximo ${(maxDiffRatio * 100).toFixed(3)}%). ` +
            `Diff en ${path.relative(ROOT, failDir)}. Si el cambio es intencional, corré npm run test:visual:update.`
    );
};

module.exports = {
    compareScreenshot,
    compareImages,
    assertValidName,
    readMaxDiffRatio,
    projectId,
    BASELINES_DIR,
    OUTPUT_DIR,
};
