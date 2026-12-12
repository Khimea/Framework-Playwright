/**
 * Resumen de accesibilidad para la portada: lee el adjunto "Accesibilidad (JSON)" que deja
 * el step de axe (support/a11y.js) en cada resultado de Allure y lo agrega por navegador.
 * Todo lo que viene de disco se valida y se recorta: la portada nunca debe romperse por un
 * adjunto corrupto, y nada de lo leído se confía como HTML (la portada lo escapa).
 */
const fs = require('fs');
const path = require('path');

const ATTACHMENT_NAME = 'Accesibilidad (JSON)';
const IMPACT_ORDER = ['critical', 'serious', 'moderate', 'minor'];
// Los adjuntos de Allure son archivos planos dentro de la carpeta de resultados.
const SAFE_SOURCE = /^[\w.-]+$/;
const MAX_ITEMS = 50;

/**
 * @typedef {{ id: string, impact: string, help: string, nodes: number }} A11yItem
 * @typedef {{ id: string, impact: string, help: string, nodes: number, scenarios: string[] }} A11yRule
 * @typedef {{ checked: number, violations: A11yRule[] }} A11ySummary
 */

/**
 * Busca adjuntos con ese nombre en el resultado y en sus steps (el step de axe adjunta
 * dentro de un step, no al nivel del test).
 * @param {any} node
 * @param {any[]} [found]
 * @returns {any[]}
 */
const findAttachments = (node, found = []) => {
    if (!node || typeof node !== 'object') return found;
    for (const attachment of Array.isArray(node.attachments) ? node.attachments : []) {
        if (attachment?.name === ATTACHMENT_NAME) found.push(attachment);
    }
    for (const step of Array.isArray(node.steps) ? node.steps : []) findAttachments(step, found);
    return found;
};

/** @param {unknown} impact */
const normalizeImpact = (impact) =>
    IMPACT_ORDER.includes(/** @type {string} */ (impact))
        ? /** @type {string} */ (impact)
        : 'minor';

/**
 * @param {unknown} raw
 * @returns {A11yItem[]}
 */
const normalizeItems = (raw) => {
    if (!Array.isArray(raw)) return [];
    return raw.slice(0, MAX_ITEMS).map((item) => ({
        id: String(item?.id ?? '').slice(0, 80),
        impact: normalizeImpact(item?.impact),
        help: String(item?.help ?? '').slice(0, 200),
        nodes: Number.isFinite(item?.nodes) && item.nodes > 0 ? Math.floor(item.nodes) : 0,
    }));
};

/**
 * Lee las violaciones de un resultado de Allure. Devuelve null si el escenario no hizo
 * chequeo de accesibilidad (o si el adjunto no se puede leer), y [] si lo hizo y salió limpio.
 * @param {any} result resultado de Allure ya parseado
 * @param {string} resultsDir
 * @returns {A11yItem[] | null}
 */
const readA11yItems = (result, resultsDir) => {
    const [attachment] = findAttachments(result);
    const source = attachment?.source;
    if (typeof source !== 'string' || !SAFE_SOURCE.test(source)) return null;
    try {
        return normalizeItems(JSON.parse(fs.readFileSync(path.join(resultsDir, source), 'utf8')));
    } catch {
        return null;
    }
};

/** @param {string} impact */
const impactRank = (impact) => IMPACT_ORDER.indexOf(impact);

/**
 * Junta las violaciones de varios escenarios: una regla por id, con el máximo de nodos
 * y los escenarios donde apareció.
 * @param {Array<{ scenario: string, items: A11yItem[] }>} entries
 * @returns {A11ySummary | null} null si ningún escenario hizo chequeo
 */
const buildA11y = (entries) => {
    if (!entries.length) return null;
    /** @type {Map<string, A11yRule>} */
    const byId = new Map();
    for (const { scenario, items } of entries) {
        for (const item of items) {
            const rule = byId.get(item.id) ?? { ...item, nodes: 0, scenarios: [] };
            rule.nodes = Math.max(rule.nodes, item.nodes);
            if (impactRank(item.impact) < impactRank(rule.impact)) rule.impact = item.impact;
            if (!rule.scenarios.includes(scenario)) rule.scenarios.push(scenario);
            byId.set(item.id, rule);
        }
    }
    const violations = [...byId.values()].sort(
        (a, b) => impactRank(a.impact) - impactRank(b.impact) || b.nodes - a.nodes
    );
    return { checked: entries.length, violations };
};

/**
 * Cuenta reglas únicas entre navegadores, por impacto.
 * @param {Array<{ a11y?: A11ySummary | null }>} browsers
 */
const countAcross = (browsers) => {
    /** @type {Map<string, string>} */
    const rules = new Map();
    for (const b of browsers) {
        for (const v of b.a11y?.violations ?? []) {
            const known = rules.get(v.id);
            if (!known || impactRank(v.impact) < impactRank(known)) rules.set(v.id, v.impact);
        }
    }
    const critical = [...rules.values()].filter((i) => i === 'critical').length;
    return { rules: rules.size, critical };
};

module.exports = {
    ATTACHMENT_NAME,
    IMPACT_ORDER,
    findAttachments,
    readA11yItems,
    buildA11y,
    countAcross,
};
