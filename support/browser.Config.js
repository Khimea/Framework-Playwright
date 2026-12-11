const playwright = require('@playwright/test');
const config = require('../playwright.config');
const projects = config.projects ?? [];
const session = require('./session');

// Todas las variables se leen al ejecutar (no al importar), así que funcionan
// tanto desde el entorno del proceso como desde el archivo .env.
/** @param {string} name */
const flag = (name) => process.env[name] === 'true';

const AD_HOSTS =
    /googlesyndication|doubleclick|googleadservices|googletagservices|adsbygoogle|adservice\.google/;

/**
 * Resuelve el objetivo de ejecución (navegador + opciones de contexto) a partir de:
 *   DEVICE        nombre de un proyecto de playwright.config.js (MobileChrome, MobileSafari...)
 *                 o de cualquier dispositivo de Playwright ("Pixel 7", "iPhone 14", "iPad Pro 11").
 *   VIEWPORT      "ANCHOxALTO" (ej. 390x844): fuerza un tamaño de pantalla, útil para probar
 *                 responsive sin emular un dispositivo concreto. Pisa el viewport de DEVICE.
 *   BROWSER_TYPE  chromium | firefox | webkit. Si no se define, se usa el navegador propio del
 *                 dispositivo (un iPhone corre en webkit) o chromium.
 * @returns {{ browserType: string, contextOptions: import('@playwright/test').BrowserContextOptions, label: string }}
 */
const resolveTarget = () => {
    const deviceName = process.env.DEVICE;
    const useDevice = Boolean(deviceName) && deviceName !== 'chromium';
    /** @type {Record<string, any>} */
    const registry = playwright.devices;

    let descriptor;
    if (useDevice) {
        descriptor =
            projects.find((p) => p.name === deviceName)?.use || registry[String(deviceName)];
        if (!descriptor) {
            const valid = [...projects.map((p) => p.name), ...Object.keys(playwright.devices)];
            throw new Error(
                `DEVICE="${deviceName}" no existe. Usá un proyecto de playwright.config.js ` +
                    `o un dispositivo de Playwright. Ejemplos: ${valid.slice(0, 8).join(', ')}...`
            );
        }
    }

    const browserType =
        process.env.BROWSER_TYPE || (descriptor && descriptor.defaultBrowserType) || 'chromium';

    // Sin DEVICE: se toman las opciones del proyecto de escritorio del navegador elegido.
    const base = descriptor || projects.find((p) => p.name === browserType)?.use || {};
    const contextOptions = { ...base };
    delete contextOptions.defaultBrowserType;

    if (process.env.VIEWPORT) {
        const match = /^(\d+)x(\d+)$/i.exec(process.env.VIEWPORT.trim());
        if (!match) {
            throw new Error(
                `VIEWPORT="${process.env.VIEWPORT}" inválido. Formato: ANCHOxALTO (ej. 390x844).`
            );
        }
        contextOptions.viewport = { width: Number(match[1]), height: Number(match[2]) };
    }
    // Firefox no soporta emulación mobile (isMobile).
    if (browserType === 'firefox') delete contextOptions.isMobile;

    return { browserType, contextOptions, label: useDevice ? deviceName : browserType };
};

const getBrowser = async () => {
    const { browserType } = resolveTarget();
    if (!['chromium', 'firefox', 'webkit'].includes(browserType)) {
        throw new Error(`BROWSER_TYPE="${browserType}" inválido. Usá chromium, firefox o webkit.`);
    }
    /** @type {Record<string, import('@playwright/test').BrowserType>} */
    const types = {
        chromium: playwright.chromium,
        firefox: playwright.firefox,
        webkit: playwright.webkit,
    };
    return types[browserType].launch({ headless: flag('HEADLESS') });
};

/**
 * @param {import('@playwright/test').Browser} browser
 */
const configureContext = async (browser) => {
    const { contextOptions } = resolveTarget();
    const options = { ...contextOptions };

    // Opt-in: por defecto se validan los certificados TLS.
    if (flag('IGNORE_HTTPS_ERRORS')) {
        options.ignoreHTTPSErrors = true;
    }
    if (flag('VIDEO')) {
        options.recordVideo = { dir: './output/videos/' };
    }

    const context = await browser.newContext(options);
    // Opt-in: aborta requests a redes de publicidad conocidas.
    if (flag('BLOCK_ADS')) {
        await context.route(
            (url) => AD_HOSTS.test(url.href),
            (route) => route.abort()
        );
    }
    session.setContext(context);
    session.setPage(await context.newPage());

    if (flag('TRACE')) {
        await context.tracing.start({ screenshots: true, snapshots: true, sources: true });
    }
};

module.exports = {
    getBrowser,
    configureContext,
    resolveTarget,
};
