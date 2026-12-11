require('module-alias/register');
const { Before, After, AfterStep, setDefaultTimeout, Status } = require('@cucumber/cucumber');
const path = require('path');
const utils = require('@utils');
const config = require('./browser.Config');

setDefaultTimeout(60 * 1000);

require('dotenv').config({
    path: path.resolve(__dirname, '../.env'),
});

Before(async () => {
    const browser = await config.getBrowser();
    global.browser = browser;
    await config.configureContext(browser);

    global.context.on('page', async (popup) => {
        await popup.waitForLoadState('load');
        await popup.bringToFront();
        global.page = popup;
    });
});

// Screenshot del paso FALLIDO, adjuntado DENTRO del paso (no en el After de
// escenario): el attachment lleva el testStepId del paso real, que es lo que el
// parser del Runner convierte en `step_screenshot { stepIndex, data }`. Un
// attachment hecho en el After de escenario llega con el testStepId del hook y
// el Runner lo descarta — por eso el screenshot de fallo nunca llegaba a Khimtest.
// Es la evidencia clave de un fallo: muestra qué veía el browser (una página
// 429/challenge, un modal inesperado, un form que no cargó).
AfterStep(async function ({ result }) {
    if (result?.status !== Status.FAILED) return;
    if (!global.page || global.page.isClosed()) return;
    try {
        this.attach(await global.page.screenshot(), 'image/png');
    } catch (error) {
        console.error('Error taking failed-step screenshot:', error);
    }
});

After(async function (scenario) {
    const failed = scenario.result?.status === Status.FAILED;
    const fileName = await utils.getNameFile(scenario);

    // Screenshot SIEMPRE en fallos; si no fall, respeta el flag SCREENSHOT
    await utils.takeScreenshot(this, fileName, failed);

    // Detiene tracing (guarda solo si fall)
    await utils.stopTracing(this, fileName, failed);

    if (global.page && !global.page.isClosed()) {
        await global.page.close();
    }
    // Playwright finaliza y escribe el .webm al cerrar el CONTEXT (no el browser).
    // Sin este close, cerrar el browser directo corta el video antes del último
    // frame — se perdía el paso final de la ejecución.
    if (global.context) {
        await global.context.close();
    }
    if (global.browser) {
        await global.browser.close();
    }

    await utils.saveVideo(this, fileName);
});
