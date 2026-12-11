/**
 * Sesión del escenario en curso: navegador, contexto y página activa.
 * Es el único lugar donde viven; el resto del código las pide con getPage(),
 * getContext() y getBrowser(), que fallan con un mensaje claro si todavía no existen.
 */

/** @type {{ browser: import('@playwright/test').Browser | null, context: import('@playwright/test').BrowserContext | null, page: import('@playwright/test').Page | null }} */
const state = { browser: null, context: null, page: null };

/**
 * @template T
 * @param {string} name
 * @param {T | null} value
 * @returns {T}
 */
const required = (name, value) => {
    if (!value) {
        throw new Error(
            `No hay ${name} activo: la sesión se abre en el hook Before de TestHooks.js. ` +
                'Los locators y actions solo pueden usarse dentro de un escenario.'
        );
    }
    return value;
};

const getBrowser = () => required('browser', state.browser);
const getContext = () => required('context', state.context);
const getPage = () => required('page', state.page);

/** Devuelve la página sin lanzar error si no existe (para limpieza y evidencia). */
const peekPage = () => state.page;
const peekContext = () => state.context;
const peekBrowser = () => state.browser;

/** @param {import('@playwright/test').Browser} browser */
const setBrowser = (browser) => {
    state.browser = browser;
};
/** @param {import('@playwright/test').BrowserContext} context */
const setContext = (context) => {
    state.context = context;
};
/** @param {import('@playwright/test').Page} page */
const setPage = (page) => {
    state.page = page;
};

const clear = () => {
    state.browser = null;
    state.context = null;
    state.page = null;
};

module.exports = {
    getBrowser,
    getContext,
    getPage,
    peekBrowser,
    peekContext,
    peekPage,
    setBrowser,
    setContext,
    setPage,
    clear,
};
