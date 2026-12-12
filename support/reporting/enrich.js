/**
 * Enriquece los resultados de Allure antes de generar el reporte:
 *  - environment.properties: con qué ambiente, navegador y versiones corrió.
 *  - executor.json: quién lo ejecutó, con link al run de CI.
 *  - categories.json: clasifica los fallos (locator roto, aserción, red, config).
 *  - parámetros por test: navegador, dispositivo y viewport (vienen como labels
 *    ALLURE_LABEL_* desde TestHooks y se pasan a parámetros visibles).
 *
 * Uso: node support/reporting/enrich.js [carpeta-de-resultados] [--keep-metadata]
 *   --keep-metadata  no pisa environment.properties ni executor.json si ya existen
 *                    (el job que publica no debe reemplazar los del job que corrió los tests)
 */
const fs = require('fs');
const os = require('os');
const path = require('path');
const { execFileSync } = require('child_process');
const { resolveEnvironment } = require('../environment');

/** Orden importa: Allure asigna cada fallo a la primera categoría que coincide. */
const CATEGORIES = [
    {
        name: 'Locator curado (revisar)',
        matchedStatuses: ['failed', 'broken'],
        messageRegex: '(?s).*Self-healing.*',
    },
    {
        name: 'Locator roto o ambiguo',
        matchedStatuses: ['failed', 'broken'],
        messageRegex: '(?s).*(waiting for (getBy|locator)|strict mode violation).*',
    },
    {
        name: 'Aserción fallida',
        matchedStatuses: ['failed', 'broken'],
        messageRegex: '(?s).*(expect\\(|Expected|Received|AssertionError|toBeVisible|toHaveText).*',
    },
    {
        name: 'Red o timeout',
        matchedStatuses: ['failed', 'broken'],
        messageRegex:
            '(?s).*(net::ERR|ETIMEDOUT|ECONNREFUSED|ENOTFOUND|Navigation timeout|Timeout .*exceeded).*',
    },
    {
        name: 'Configuración o entorno',
        matchedStatuses: ['failed', 'broken'],
        messageRegex:
            '(?s).*(WEB_URL|DEVICE=|VIEWPORT=|BROWSER_TYPE|No hay (page|context|browser) activo|Falta la clave).*',
    },
    { name: 'Defectos del producto', matchedStatuses: ['failed'] },
    { name: 'Defectos del test', matchedStatuses: ['broken'] },
];

/** labels ALLURE_LABEL_* -> nombre del parámetro que se muestra */
const LABEL_TO_PARAMETER = {
    browser: 'Navegador',
    device: 'Dispositivo',
    viewport: 'Viewport',
};

/**
 * Lee un JSON; devuelve null (con aviso) si está corrupto, para que un solo
 * resultado dañado no detenga la publicación de todos los reportes.
 * @param {string} file
 */
const readJsonSafe = (file) => {
    try {
        return JSON.parse(fs.readFileSync(file, 'utf8'));
    } catch (error) {
        console.warn(
            `Se omite ${path.basename(file)}: ${error instanceof Error ? error.message : error}`
        );
        return null;
    }
};

/** @param {string[]} args */
const git = (args) => {
    try {
        return execFileSync('git', args, {
            encoding: 'utf8',
            stdio: ['ignore', 'pipe', 'ignore'],
        }).trim();
    } catch {
        return '';
    }
};

/** @param {string} id */
const version = (id) => {
    try {
        return JSON.parse(fs.readFileSync(require.resolve(`${id}/package.json`), 'utf8')).version;
    } catch {
        return 'desconocida';
    }
};

const environmentName = (/** @type {NodeJS.ProcessEnv} */ env) =>
    String(env.ENV || '').trim() || 'default';

/**
 * URL efectiva de la corrida: WEB_URL o, si no está, la del ambiente (ENV).
 * @param {NodeJS.ProcessEnv} env
 */
const effectiveUrl = (env) => {
    try {
        return resolveEnvironment(env).baseUrl;
    } catch {
        return env.WEB_URL || 'no definida';
    }
};

/**
 * @param {NodeJS.ProcessEnv} env
 * @param {{ browser?: string, device?: string, viewport?: string }} [info]
 * @returns {Record<string, string>}
 */
const buildEnvironment = (env, info = {}) => {
    const commit = env.GITHUB_SHA || git(['rev-parse', 'HEAD']);
    const healing = ['true', '1', 'yes'].includes(String(env.HEALING).toLowerCase());
    /** @type {Record<string, string>} */
    const entries = {
        Navegador: info.browser || env.BROWSER_TYPE || 'chromium',
        Dispositivo: info.device || env.DEVICE || 'escritorio',
        Viewport: info.viewport || env.VIEWPORT || 'por defecto',
        Ambiente: environmentName(env),
        URL: effectiveUrl(env),
        Node: process.version,
        Sistema: `${os.platform()} ${os.release()}`,
        Playwright: version('@playwright/test'),
        Cucumber: version('@cucumber/cucumber'),
        SelfHealing: healing ? `activo (${env.HEALING_PROVIDER || 'anthropic'})` : 'apagado',
        Commit: commit ? commit.slice(0, 10) : 'desconocido',
        Rama: env.GITHUB_REF_NAME || git(['rev-parse', '--abbrev-ref', 'HEAD']) || 'desconocida',
    };
    return entries;
};

/** @param {Record<string, string>} entries */
const toProperties = (entries) =>
    Object.entries(entries)
        .map(([key, value]) => `${key}=${String(value).replace(/[\r\n]+/g, ' ')}`)
        .join('\n') + '\n';

/** @param {NodeJS.ProcessEnv} env */
const buildExecutor = (env) => {
    if (env.GITHUB_ACTIONS === 'true' && env.GITHUB_REPOSITORY) {
        const server = env.GITHUB_SERVER_URL || 'https://github.com';
        return {
            name: 'GitHub Actions',
            type: 'github',
            url: `${server}/${env.GITHUB_REPOSITORY}`,
            buildOrder: Number(env.GITHUB_RUN_NUMBER) || undefined,
            buildName: `Run #${env.GITHUB_RUN_NUMBER || '?'} · ${env.GITHUB_WORKFLOW || 'workflow'}`,
            buildUrl: `${server}/${env.GITHUB_REPOSITORY}/actions/runs/${env.GITHUB_RUN_ID}`,
            reportName: 'Reporte Allure',
        };
    }
    return {
        name: 'Ejecución local',
        type: 'local',
        buildName: os.hostname(),
        reportName: 'Reporte Allure',
    };
};

/**
 * Pasa los labels navegador/dispositivo/viewport a parámetros visibles del test.
 * @param {string} dir
 * @returns {number} cantidad de resultados modificados
 */
const labelsToParameters = (dir) => {
    let changed = 0;
    for (const file of fs.readdirSync(dir).filter((f) => f.endsWith('-result.json'))) {
        const full = path.join(dir, file);
        const result = readJsonSafe(full);
        if (!result) continue;
        const parameters = result.parameters ?? [];
        const labels = result.labels ?? [];
        const kept = [];
        let touched = false;
        for (const label of labels) {
            const name = /** @type {Record<string, string>} */ (LABEL_TO_PARAMETER)[label.name];
            if (name) {
                if (!parameters.some((/** @type {any} */ p) => p.name === name)) {
                    parameters.push({ name, value: label.value });
                }
                touched = true;
            } else {
                kept.push(label);
            }
        }
        if (touched) {
            result.parameters = parameters;
            result.labels = kept;
            fs.writeFileSync(full, JSON.stringify(result));
            changed++;
        }
    }
    return changed;
};

/**
 * Con qué navegador, dispositivo y viewport corrió, leído de los propios
 * resultados (labels, o parámetros si ya se convirtieron). El entorno de este
 * proceso puede ser otro: el reporte se genera en un paso distinto al de los tests.
 * @param {string} dir
 */
const runInfoFrom = (dir) => {
    const file = fs.readdirSync(dir).find((f) => f.endsWith('-result.json'));
    if (!file) return {};
    const result = readJsonSafe(path.join(dir, file));
    if (!result) return {};
    /** @param {string} label @param {string} parameter */
    const pick = (label, parameter) =>
        result.labels?.find((/** @type {any} */ l) => l.name === label)?.value ??
        result.parameters?.find((/** @type {any} */ p) => p.name === parameter)?.value;
    return {
        browser: pick('browser', 'Navegador'),
        device: pick('device', 'Dispositivo'),
        viewport: pick('viewport', 'Viewport'),
    };
};

/**
 * @param {string} dir carpeta de resultados de Allure
 * @param {NodeJS.ProcessEnv} [env]
 * @param {{ keepMetadata?: boolean }} [options]
 */
const enrich = (dir, env = process.env, options = {}) => {
    if (!fs.existsSync(dir)) throw new Error(`No existe la carpeta de resultados: ${dir}`);
    const info = runInfoFrom(dir);

    /** @param {string} name @param {string} content */
    const writeMetadata = (name, content) => {
        const file = path.join(dir, name);
        if (options.keepMetadata && fs.existsSync(file)) return;
        fs.writeFileSync(file, content);
    };
    writeMetadata('environment.properties', toProperties(buildEnvironment(env, info)));
    writeMetadata('executor.json', JSON.stringify(buildExecutor(env), null, 2));
    fs.writeFileSync(path.join(dir, 'categories.json'), JSON.stringify(CATEGORIES, null, 2));
    return { parameters: labelsToParameters(dir) };
};

if (require.main === module) {
    // Como el paso de generar el reporte no pasa por los hooks, se lee .env acá
    // para que el ambiente (WEB_URL, HEALING...) quede igual que en la corrida.
    require('dotenv').config({ path: path.resolve(__dirname, '../../.env'), quiet: true });
    const args = process.argv.slice(2);
    const dir = args.find((a) => !a.startsWith('--')) || 'output/allure-results';
    const { parameters } = enrich(dir, process.env, {
        keepMetadata: args.includes('--keep-metadata'),
    });
    console.log(`Allure enriquecido en ${dir} (${parameters} resultado(s) con parámetros)`);
}

module.exports = {
    enrich,
    buildEnvironment,
    buildExecutor,
    toProperties,
    labelsToParameters,
    CATEGORIES,
};
