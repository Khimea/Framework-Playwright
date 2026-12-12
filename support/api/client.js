/**
 * Cliente de API para el backend de Demoblaze, sobre el APIRequestContext de Playwright
 * (sin navegador). Sirve para validar el backend y para preparar datos antes de la UI.
 *
 * Todo lo que se registra o se adjunta a Allure pasa antes por el enmascarado: nunca
 * se publican contraseñas, tokens ni cabeceras de autenticación.
 */
const { request } = require('@playwright/test');

const API_URL_POR_DEFECTO = 'https://api.demoblaze.com';
const TIMEOUT_POR_DEFECTO_MS = 15 * 1000;
const MAX_CUERPO = 800;
const MASCARA = '***';
// Claves cuyo valor jamás debe salir en un reporte o en un log.
const CLAVE_SECRETA = /pass|token|secret|auth|cookie|key|credential/i;

/** Devuelve la base de la API (API_URL o la pública de Demoblaze), sin barra final. */
const resolverBaseUrl = (env = process.env) =>
    (env.API_URL || '').trim().replace(/\/+$/, '') || API_URL_POR_DEFECTO;

/** Codifica la contraseña como lo hace el front de Demoblaze (btoa). */
/** @param {string} password */
const codificarPassword = (password) => Buffer.from(String(password), 'utf8').toString('base64');

/**
 * Cuerpo del POST /login. La contraseña viaja en base64, igual que desde la web.
 * @param {string} username
 * @param {string} password
 */
const construirLogin = (username, password) => ({
    username: String(username),
    password: codificarPassword(password),
});

/**
 * Corta el texto a `max` caracteres indicando cuántos se omitieron.
 * @param {any} texto
 * @param {number} [max]
 */
const recortar = (texto, max = MAX_CUERPO) => {
    const s = String(texto);
    return s.length > max ? `${s.slice(0, max)}… [+${s.length - max} caracteres]` : s;
};

/**
 * Enmascara secretos en un valor cualquiera: por clave (password, token, auth…), por
 * patrón ("Auth_token: xxx") y por los valores sensibles conocidos (`secretos`, p. ej.
 * la contraseña en claro y en base64).
 * @param {any} valor
 * @param {string[]} [secretos]
 * @returns {any}
 */
const enmascarar = (valor, secretos = []) => {
    const conocidos = secretos.filter((s) => typeof s === 'string' && s.length > 0);
    const texto = (/** @type {string} */ s) => {
        let out = s.replace(/(auth[_-]?token\s*[:=]\s*)\S+/gi, `$1${MASCARA}`);
        for (const secreto of conocidos) out = out.split(secreto).join(MASCARA);
        return out;
    };
    /** @type {(v: any) => any} */
    const visitar = (v) => {
        if (typeof v === 'string') return texto(v);
        if (Array.isArray(v)) return v.map(visitar);
        if (v && typeof v === 'object') {
            return Object.fromEntries(
                Object.entries(v).map(([k, val]) => [
                    k,
                    CLAVE_SECRETA.test(k) ? MASCARA : visitar(val),
                ])
            );
        }
        return v;
    };
    return visitar(valor);
};

/** Cuerpo → texto legible, enmascarado y recortado. */
/**
 * @param {any} cuerpo
 * @param {string[]} [secretos]
 */
const cuerpoSeguro = (cuerpo, secretos = []) => {
    if (cuerpo === undefined || cuerpo === null || cuerpo === '') return '';
    const limpio = enmascarar(cuerpo, secretos);
    return recortar(typeof limpio === 'string' ? limpio : JSON.stringify(limpio));
};

/**
 * Resumen de un intercambio HTTP, apto para adjuntar al reporte (sin secretos).
 * @param {{ metodo: string, ruta: string, status: number, duracionMs: number, peticion?: any, respuesta?: any }} datos
 * @param {string[]} [secretos]
 */
const resumirIntercambio = (datos, secretos = []) => ({
    metodo: datos.metodo,
    ruta: datos.ruta,
    status: datos.status,
    duracionMs: datos.duracionMs,
    peticion: cuerpoSeguro(datos.peticion, secretos),
    respuesta: cuerpoSeguro(datos.respuesta, secretos),
});

/**
 * Adjunta el resumen al reporte Allure como JSON. Se llama durante el step (dentro de la
 * llamada a la API); si Allure no está disponible o falla, se ignora.
 * @param {ReturnType<typeof resumirIntercambio>} resumen
 */
const adjuntarAAllure = async (resumen) => {
    try {
        const allure = require('allure-js-commons');
        await allure.attachment(
            `API ${resumen.metodo} ${resumen.ruta} -> ${resumen.status}`,
            JSON.stringify(resumen, null, 2),
            { contentType: 'application/json', fileExtension: '.json' }
        );
    } catch (error) {
        console.error('No se pudo adjuntar la llamada de API a Allure:', error);
    }
};

/**
 * Crea el cliente. `adjuntar` (opcional) recibe el resumen de cada llamada; se invoca
 * desde el step, nunca desde un hook, y un fallo al adjuntar no rompe el test.
 * @param {{ baseURL?: string, timeout?: number, secretos?: string[], adjuntar?: (resumen: ReturnType<typeof resumirIntercambio>) => Promise<void> | void }} [opciones]
 */
const crearCliente = async (opciones = {}) => {
    const baseURL = opciones.baseURL || resolverBaseUrl();
    const timeout = opciones.timeout || TIMEOUT_POR_DEFECTO_MS;
    const secretos = [...(opciones.secretos || [])];
    const context = await request.newContext({
        baseURL,
        timeout,
        extraHTTPHeaders: { Accept: 'application/json' },
    });
    /** @type {ReturnType<typeof resumirIntercambio>[]} */
    const historial = [];

    /**
     * @param {'GET' | 'POST'} metodo
     * @param {string} ruta
     * @param {any} [cuerpo]
     */
    const llamar = async (metodo, ruta, cuerpo) => {
        const inicio = Date.now();
        const respuesta = await context.fetch(ruta, {
            method: metodo,
            ...(cuerpo !== undefined ? { data: cuerpo } : {}),
        });
        const texto = await respuesta.text();
        /** @type {any} */
        let json = null;
        try {
            json = JSON.parse(texto);
        } catch {
            // Respuesta no JSON: se conserva el texto.
        }
        const resumen = resumirIntercambio(
            {
                metodo,
                ruta,
                status: respuesta.status(),
                duracionMs: Date.now() - inicio,
                peticion: cuerpo,
                respuesta: texto,
            },
            secretos
        );
        historial.push(resumen);
        try {
            await opciones.adjuntar?.(resumen);
        } catch {
            // Adjuntar es evidencia: nunca debe romper el test.
        }
        return { status: respuesta.status(), texto, json };
    };

    return {
        baseURL,
        historial,
        /** Registra valores a enmascarar en todo lo que se adjunte (p. ej. la contraseña). */
        registrarSecretos: (/** @type {string[]} */ ...valores) => secretos.push(...valores),
        /** POST /login: éxito → texto "Auth_token: ..."; error → {errorMessage}. */
        login: (/** @type {string} */ username, /** @type {string} */ password) =>
            llamar('POST', '/login', construirLogin(username, password)),
        /** GET /entries: catálogo completo ({Items: [...]}). */
        listarProductos: () => llamar('GET', '/entries'),
        /** POST /view: ficha de un producto por id. */
        verProducto: (/** @type {number | string} */ id) =>
            llamar('POST', '/view', { id: String(id) }),
        dispose: () => context.dispose(),
    };
};

module.exports = {
    API_URL_POR_DEFECTO,
    resolverBaseUrl,
    codificarPassword,
    construirLogin,
    recortar,
    enmascarar,
    cuerpoSeguro,
    resumirIntercambio,
    adjuntarAAllure,
    crearCliente,
};
