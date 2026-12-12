const fs = require('fs');
const path = require('path');

const DATA_DIR = path.resolve(__dirname, '../data');
const ENVIRONMENTS_DIR = path.join(DATA_DIR, 'environments');
const SAFE_NAME = /^[a-z0-9_-]+$/i;

/** @param {string} what @param {string} value */
const assertSafeName = (what, value) => {
    if (!SAFE_NAME.test(value)) {
        throw new Error(
            `${what} inválido: "${value}". Solo se permiten letras, números, "-" y "_".`
        );
    }
};

/** Ambientes disponibles, leídos de data/environments/*.json (no hardcodeados). */
const listEnvironments = () => {
    if (!fs.existsSync(ENVIRONMENTS_DIR)) return [];
    return fs
        .readdirSync(ENVIRONMENTS_DIR)
        .filter((f) => f.endsWith('.json'))
        .map((f) => f.slice(0, -5))
        .sort();
};

/** @param {string} value @returns {string} */
const readEnvName = (value) => {
    const name = value.trim();
    assertSafeName('ENV', name);
    return name;
};

/**
 * Resuelve el ambiente de la corrida a partir de ENV. Se lee process.env en cada llamada.
 * Precedencia de la URL: WEB_URL explícita > baseUrl del ambiente. Sin ENV: solo WEB_URL.
 * @param {NodeJS.ProcessEnv} [env]
 * @returns {{ name: string, baseUrl: string, dataDir: string }}
 */
const resolveEnvironment = (env = process.env) => {
    const rawName = (env.ENV || '').trim();
    const webUrl = (env.WEB_URL || '').trim();

    if (!rawName) {
        if (!webUrl) throw new Error('WEB_URL environment variable is not defined');
        return { name: 'default', baseUrl: webUrl, dataDir: DATA_DIR };
    }

    const name = readEnvName(rawName);
    const file = path.join(ENVIRONMENTS_DIR, `${name}.json`);
    if (!fs.existsSync(file)) {
        const available = listEnvironments();
        throw new Error(
            `ENV desconocido: "${name}". Ambientes disponibles: ${available.length ? available.join(', ') : '(ninguno)'}.`
        );
    }

    /** @type {{ baseUrl?: string }} */
    const config = JSON.parse(fs.readFileSync(file, 'utf8'));
    const baseUrl = webUrl || (config.baseUrl || '').trim();
    if (!baseUrl) {
        throw new Error(`El ambiente "${name}" no define baseUrl y no hay WEB_URL en el entorno.`);
    }
    return { name, baseUrl, dataDir: path.join(DATA_DIR, name) };
};

/**
 * Carga data/<ENV>/<name>.json y, si no existe, cae a data/<name>.json.
 * @param {string} name nombre del JSON sin extensión
 * @param {NodeJS.ProcessEnv} [env]
 * @returns {any}
 */
const loadData = (name, env = process.env) => {
    assertSafeName('Nombre de datos', name);
    const rawName = (env.ENV || '').trim();
    const candidates = [];
    if (rawName) candidates.push(path.join(DATA_DIR, readEnvName(rawName), `${name}.json`));
    candidates.push(path.join(DATA_DIR, `${name}.json`));

    const found = candidates.find((f) => fs.existsSync(f));
    if (!found)
        throw new Error(
            `No existe el JSON de datos "${name}" (buscado en: ${candidates.join(', ')})`
        );
    return JSON.parse(fs.readFileSync(found, 'utf8'));
};

module.exports = { resolveEnvironment, loadData, listEnvironments };
