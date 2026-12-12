/**
 * Historial de performance: guarda las últimas duraciones de cada escenario
 * (por nombre + navegador + dispositivo) para detectar los que se ponen lentos.
 *
 * Uso: node support/reporting/history.js <carpeta-resultados> <historial-entrada> <historial-salida>
 *   <carpeta-resultados>/<navegador>-reportes/allure-results/*-result.json
 *   <historial-entrada>  performance-history.json previo (opcional: si no existe o está
 *                        corrupto se empieza vacío, con un aviso)
 *   <historial-salida>   performance-history.json nuevo (se crea la carpeta si falta)
 */
const fs = require('fs');
const path = require('path');

/** Cantidad máxima de duraciones que se guardan por escenario. */
const HISTORY_LIMIT = 20;
/** Mínimo de muestras previas para poder decir que un escenario es lento. */
const MIN_SAMPLES = 3;
/** Un escenario es lento si supera esta proporción de su mediana... */
const SLOW_RATIO = 1.5;
/** ...y además la diferencia absoluta contra la mediana supera esto (ms). */
const SLOW_MIN_DELTA_MS = 3000;

const SAFE_BROWSER = /^([a-z0-9][a-z0-9_-]*)-reportes$/i;

/**
 * Lee un JSON; devuelve null (con aviso) si no existe o está corrupto.
 * @param {string} file
 */
const readJson = (file) => {
    try {
        return JSON.parse(fs.readFileSync(file, 'utf8'));
    } catch (error) {
        console.warn(
            `Se omite ${path.basename(file)}: ${error instanceof Error ? error.message : error}`
        );
        return null;
    }
};

/**
 * Mediana de una lista de números (null si está vacía).
 * @param {number[]} values
 */
const median = (values) => {
    const nums = values.filter((v) => Number.isFinite(v)).sort((a, b) => a - b);
    if (!nums.length) return null;
    const mid = Math.floor(nums.length / 2);
    return nums.length % 2 ? nums[mid] : (nums[mid - 1] + nums[mid]) / 2;
};

/**
 * Decide si una duración es lenta frente a las muestras previas.
 * Sin muestras suficientes no hay marca.
 * @param {number} durationMs
 * @param {number[]} [samples] duraciones previas (sin incluir la actual)
 * @returns {{ slow: boolean, medianMs: number | null, deltaMs: number | null }}
 */
const detectSlow = (durationMs, samples = []) => {
    const valid = samples.filter((v) => Number.isFinite(v) && v >= 0);
    if (valid.length < MIN_SAMPLES || !Number.isFinite(durationMs)) {
        return { slow: false, medianMs: null, deltaMs: null };
    }
    const medianMs = /** @type {number} */ (median(valid));
    const deltaMs = durationMs - medianMs;
    return {
        slow: durationMs > medianMs * SLOW_RATIO && deltaMs > SLOW_MIN_DELTA_MS,
        medianMs,
        deltaMs,
    };
};

/**
 * Clave estable de un escenario en el historial.
 * @param {string} name @param {string} browser @param {string} [device]
 */
const scenarioKey = (name, browser, device = '') => `${browser} | ${device} | ${name}`;

/**
 * Agrupa los *-result.json de una carpeta por escenario (historyId), con todos sus intentos.
 * @param {string} resultsDir
 * @returns {Map<string, any[]>}
 */
const loadAttempts = (resultsDir) => {
    /** @type {Map<string, any[]>} */
    const byTest = new Map();
    for (const file of fs.readdirSync(resultsDir).filter((f) => f.endsWith('-result.json'))) {
        const result = readJson(path.join(resultsDir, file));
        if (!result) continue; // un resultado corrupto no debe tumbar nada
        const key = result.historyId || result.fullName || result.uuid;
        byTest.set(key, [...(byTest.get(key) ?? []), result]);
    }
    return byTest;
};

/** @param {any} result @param {string} label @param {string} parameter */
const pick = (result, label, parameter) =>
    result.labels?.find((/** @type {any} */ l) => l.name === label)?.value ??
    result.parameters?.find((/** @type {any} */ p) => p.name === parameter)?.value ??
    '';

/**
 * @typedef {{
 *   key: string, name: string, device: string, status: string, durationMs: number,
 *   attempts: number
 * }} ScenarioRun
 */

/**
 * Convierte los intentos de un escenario en una corrida: la duración es la del
 * intento final (los fallidos no cuentan) y `attempts` dice cuántos hubo.
 * @param {any[]} attempts
 * @param {string} browser
 * @returns {ScenarioRun}
 */
const scenarioFromAttempts = (attempts, browser) => {
    const sorted = [...attempts].sort((a, b) => (a.start ?? 0) - (b.start ?? 0));
    const final = sorted[sorted.length - 1];
    const durationMs = Math.max(0, (Number(final.stop) || 0) - (Number(final.start) || 0));
    const name = String(final.name ?? final.fullName ?? final.uuid ?? 'sin nombre');
    const device = String(pick(final, 'device', 'Dispositivo'));
    return {
        key: scenarioKey(name, browser, device),
        name,
        device,
        status: final.status,
        durationMs: Number.isFinite(durationMs) ? durationMs : 0,
        attempts: sorted.length,
    };
};

/**
 * Corridas de todos los navegadores bajo <root>/<navegador>-reportes/allure-results.
 * @param {string} root
 * @returns {ScenarioRun[]}
 */
const collectRuns = (root) => {
    if (!fs.existsSync(root)) return [];
    /** @type {ScenarioRun[]} */
    const runs = [];
    for (const dir of fs.readdirSync(root)) {
        const browser = SAFE_BROWSER.exec(dir)?.[1];
        const resultsDir = browser && path.join(root, dir, 'allure-results');
        if (!browser || !resultsDir || !fs.existsSync(resultsDir)) continue;
        for (const attempts of loadAttempts(resultsDir).values()) {
            runs.push(scenarioFromAttempts(attempts, browser));
        }
    }
    return runs;
};

/**
 * Normaliza un historial leído de disco: descarta lo que no tenga forma válida.
 * @param {unknown} raw
 * @returns {Record<string, number[]>}
 */
const normalizeHistory = (raw) => {
    /** @type {Record<string, number[]>} */
    const clean = {};
    const scenarios = /** @type {any} */ (raw)?.scenarios;
    if (!scenarios || typeof scenarios !== 'object' || Array.isArray(scenarios)) return clean;
    for (const [key, samples] of Object.entries(scenarios)) {
        if (!Array.isArray(samples)) continue;
        const nums = samples.filter((v) => typeof v === 'number' && Number.isFinite(v) && v >= 0);
        if (nums.length) clean[key] = nums.slice(-HISTORY_LIMIT);
    }
    return clean;
};

/**
 * Lee el historial; si falta, está corrupto o no tiene forma válida empieza vacío.
 * @param {string | undefined} file
 * @returns {Record<string, number[]>}
 */
const readHistory = (file) => {
    if (!file || !fs.existsSync(file)) return {};
    const raw = readJson(file);
    if (raw === null) {
        console.warn(`Historial ilegible en ${file}: se empieza vacío`);
        return {};
    }
    return normalizeHistory(raw);
};

/**
 * Suma las duraciones de esta corrida al historial (con tope de HISTORY_LIMIT).
 * Solo cuentan los escenarios que pasaron: un fallo rápido o un timeout no
 * representan la performance normal. No modifica el historial recibido.
 * @param {Record<string, number[]>} history
 * @param {ScenarioRun[]} runs
 * @param {number} [limit]
 * @returns {Record<string, number[]>}
 */
const mergeHistory = (history, runs, limit = HISTORY_LIMIT) => {
    /** @type {Record<string, number[]>} */
    const next = {};
    for (const [key, samples] of Object.entries(history)) next[key] = samples.slice(-limit);
    for (const run of runs) {
        if (run.status !== 'passed' || !run.durationMs) continue;
        next[run.key] = [...(next[run.key] ?? []), run.durationMs].slice(-limit);
    }
    return next;
};

/** @param {string} resultsRoot @param {string | undefined} fileIn @param {string} fileOut */
const updateHistory = (resultsRoot, fileIn, fileOut) => {
    const merged = mergeHistory(readHistory(fileIn), collectRuns(resultsRoot));
    fs.mkdirSync(path.dirname(path.resolve(fileOut)), { recursive: true });
    fs.writeFileSync(
        fileOut,
        JSON.stringify({ version: 1, limit: HISTORY_LIMIT, scenarios: merged }, null, 2)
    );
    return merged;
};

if (require.main === module) {
    const [resultsRoot = 'results', fileIn, fileOut = 'performance-history.json'] =
        process.argv.slice(2);
    const merged = updateHistory(resultsRoot, fileIn, fileOut);
    console.log(
        `Historial de performance escrito en ${fileOut} (${Object.keys(merged).length} escenario(s))`
    );
}

module.exports = {
    HISTORY_LIMIT,
    MIN_SAMPLES,
    SLOW_RATIO,
    SLOW_MIN_DELTA_MS,
    readJson,
    median,
    detectSlow,
    scenarioKey,
    loadAttempts,
    scenarioFromAttempts,
    collectRuns,
    normalizeHistory,
    readHistory,
    mergeHistory,
    updateHistory,
};
