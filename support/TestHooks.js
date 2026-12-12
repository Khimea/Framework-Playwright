require('module-alias/register');
const { Before, After, AfterStep, setDefaultTimeout, Status } = require('@cucumber/cucumber');
const path = require('path');
const utils = require('@utils');
const session = require('@session');
const healing = require('@healing');
const { readConfig } = require('./healing/config');
const config = require('./browser.Config');

setDefaultTimeout(60 * 1000);

require('dotenv').config({
    path: path.resolve(__dirname, '../.env'),
});

Before(async () => {
    session.clear();
    const browser = await config.getBrowser();
    session.setBrowser(browser);
    await config.configureContext(browser);

    // Si una acción abre un popup o pestaña nueva, la sesión pasa a esa página.
    session.getContext().on('page', async (popup) => {
        await popup.waitForLoadState('load');
        await popup.bringToFront();
        session.setPage(popup);
    });
});

// Captura del paso FALLIDO, adjuntada dentro del propio paso (no en el After del
// escenario) para que el reporte la asocie al paso que falló. Muestra qué veía el
// navegador: un modal inesperado, un formulario que no cargó, una página de error.
AfterStep(async function ({ result }) {
    if (result?.status !== Status.FAILED) return;
    const page = session.peekPage();
    if (!page || page.isClosed()) return;
    try {
        this.attach(await page.screenshot(), 'image/png');
    } catch (error) {
        console.error('Error taking failed-step screenshot:', error);
    }
});

After(async function (scenario) {
    const failed = scenario.result?.status === Status.FAILED;
    const fileName = await utils.getNameFile(scenario);

    // Screenshot SIEMPRE en fallos; si no falló, respeta el flag SCREENSHOT
    await utils.takeScreenshot(this, fileName, failed);

    // Detiene tracing (guarda solo si falló)
    await utils.stopTracing(this, fileName, failed);

    const page = session.peekPage();
    if (page && !page.isClosed()) {
        await page.close();
    }
    // Playwright finaliza y escribe el .webm al cerrar el CONTEXT (no el browser).
    // Sin este close, cerrar el browser directo corta el video antes del último
    // frame: se perdía el paso final de la ejecución.
    await session.peekContext()?.close();
    await session.peekBrowser()?.close();

    await utils.saveVideo(this, fileName);
    session.clear();

    // Self-healing: un escenario curado pasa con aviso, no limpio.
    const healed = healing.takeEvents();
    if (healed.length > 0) {
        this.attach(JSON.stringify(healed, null, 2), 'application/json');
        if (readConfig().failOnHeal) {
            throw new Error(
                `Self-healing curó ${healed.length} locator(es) y HEALING_FAIL_ON_HEAL=true: ` +
                    healed.map((e) => e.name).join(', ')
            );
        }
    }
});
