require('module-alias/register');
// Registra el runtime de Allure: sin esta carga, allure.tag() y allure.attachment()
// llamados desde los steps o las acciones se pierden en silencio (runtime vacío).
require('allure-cucumberjs');
const { Before, After, AfterStep, setDefaultTimeout, Status } = require('@cucumber/cucumber');
const path = require('path');
const utils = require('@utils');
const session = require('@session');
const healing = require('@healing');
const { readConfig } = require('./healing/config');
const config = require('./browser.Config');
const { crearCliente, adjuntarAAllure } = require('./api/client');

setDefaultTimeout(60 * 1000);

require('dotenv').config({
    path: path.resolve(__dirname, '../.env'),
});

// Allure convierte las variables ALLURE_LABEL_* en labels de cada test. Así el
// reporte sabe con qué navegador y dispositivo corrió, y generate-report lo muestra
// como parámetros (dentro de un hook, Allure asociaría los datos al hook, no al test).
try {
    const target = config.resolveTarget();
    process.env.ALLURE_LABEL_browser = target.browserType;
    process.env.ALLURE_LABEL_device = process.env.DEVICE || 'escritorio';
    if (process.env.VIEWPORT) process.env.ALLURE_LABEL_viewport = process.env.VIEWPORT;
} catch {
    // Un DEVICE o BROWSER_TYPE inválido se informa con un mensaje claro en el hook Before.
}

Before({ tags: 'not @api' }, async () => {
    session.clear();
    const browser = await config.getBrowser();
    session.setBrowser(browser);
    await config.configureContext(browser);

    // Si una acción abre un popup o pestaña nueva, la sesión pasa a esa página.
    session.getContext().on('page', async (popup) => {
        try {
            await popup.waitForLoadState('load');
            // Páginas efímeras (p. ej. la en blanco que abre axe) se cierran solas: ignorarlas.
            if (popup.isClosed()) return;
            await popup.bringToFront();
            session.setPage(popup);
        } catch {
            // El popup se cerró mientras cargaba: no hay nada a lo que cambiar.
        }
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

After({ tags: 'not @api' }, async function (scenario) {
    // Si el escenario va a fallar por HEALING_FAIL_ON_HEAL, también se conserva la
    // evidencia (captura y traza) como en cualquier otro fallo.
    const healed = healing.takeEvents();
    const failOnHeal = healed.length > 0 && readConfig().failOnHeal;
    const failed = scenario.result?.status === Status.FAILED || failOnHeal;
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

    // Self-healing: un escenario curado pasa con aviso, no limpio (salvo HEALING_FAIL_ON_HEAL).
    if (failOnHeal) {
        throw new Error(
            `Self-healing curó ${healed.length} locator(es) y HEALING_FAIL_ON_HEAL=true: ` +
                healed.map((e) => e.name).join(', ')
        );
    }
});

// Escenarios @api: solo el cliente HTTP de Playwright, sin navegador ni sesión de UI.
// No se pisa el label "browser": Allure lo lee al iniciar el test, antes del Before, así
// que cambiarlo aquí contaminaría al escenario siguiente.
Before({ tags: '@api' }, async function () {
    this.api = await crearCliente({ adjuntar: adjuntarAAllure });
});

After({ tags: '@api' }, async function () {
    await this.api?.dispose();
    this.api = null;
});
