const headless = process.env.HEADLESS === 'true';
const recordVideo = process.env.VIDEO === 'true';
const trace = process.env.TRACE === 'true';
// Opt-in: prenderlo cambia el comportamiento de los casos ya automatizados
// (aborta requests a las redes de ads), así que no va activo por default.
const blockAds = process.env.BLOCK_ADS === 'true';
// Opt-in: desactiva la validacion de certificados HTTPS (solo ambientes de prueba con certificado propio).
const ignoreHttpsErrors = process.env.IGNORE_HTTPS_ERRORS === 'true';
const AD_HOSTS =
    /googlesyndication|doubleclick|googleadservices|googletagservices|adsbygoogle|adservice\.google/;
const browserType = process.env.BROWSER_TYPE || 'chromium';
const device = process.env.DEVICE || 'chromium';
const isMobile = process.env.MOBILE === 'true';
const config = require('../playwright.config');

const getBrowser = async () => {
    let browser;
    const pw = require('@playwright/test')[browserType];

    const cdpUrl = process.env.PLAYWRIGHT_CDP_URL;
    if (cdpUrl && browserType === 'chromium') {
        // headless lo controla quien lanzó el browser remoto (CODEGEN server)
        browser = await pw.connectOverCDP(cdpUrl);
    } else {
        browser = await pw.launch({ headless: headless });
    }
    return browser;
};

/**
 * @param {import('@playwright/test').Browser} browser
 */
const configureContext = async (browser) => {
    const devices = isMobile ? device : browserType;
    /** @type {import('@playwright/test').BrowserContextOptions} */
    let contextOptions = config.projects.find((project) => project.name === devices)?.use || {};
    // Opt-in: por defecto se validan los certificados TLS.
    contextOptions = { ...contextOptions };
    if (ignoreHttpsErrors) {
        contextOptions.ignoreHTTPSErrors = true;
    }
    if (recordVideo) {
        contextOptions.recordVideo = { dir: './output/videos/' };
    }
    const context = await browser.newContext(contextOptions);
    if (blockAds) {
        await context.route(
            (url) => AD_HOSTS.test(url.href),
            (route) => route.abort()
        );
    }
    global.context = context;
    global.page = await context.newPage();

    if (trace) {
        await context.tracing.start({ screenshots: true, snapshots: true, sources: true });
    }
};

module.exports = {
    getBrowser,
    configureContext,
};
