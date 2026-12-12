/**
 * Accesibilidad automática con axe-core.
 *
 * Config (se lee en cada llamada, no al importar):
 *   A11Y_MODE         report (default: adjunta a Allure y no falla) | strict (falla si hay violaciones)
 *   A11Y_FAIL_IMPACT  minor | moderate | serious | critical (default serious): umbral para fallar en strict
 */
const { escapeHtml } = require('./reporting/html');
const session = require('./session');

const DEFAULT_TAGS = ['wcag2a', 'wcag2aa'];
const IMPACTS = ['minor', 'moderate', 'serious', 'critical'];
const MAX_SELECTORS = 3;

/**
 * Normaliza el valor de un impacto; si no es válido devuelve el fallback.
 * @param {unknown} value
 * @param {string} fallback
 */
const normalizeImpact = (value, fallback) => {
    const impact = String(value ?? '')
        .trim()
        .toLowerCase();
    return IMPACTS.includes(impact) ? impact : fallback;
};

/**
 * Lee A11Y_MODE y A11Y_FAIL_IMPACT del entorno. Un valor inválido cae al default.
 * @param {NodeJS.ProcessEnv} [env]
 * @returns {{ mode: 'report' | 'strict', failImpact: string }}
 */
const readConfig = (env = process.env) => {
    const mode = String(env.A11Y_MODE ?? '')
        .trim()
        .toLowerCase();
    return {
        mode: mode === 'strict' ? 'strict' : 'report',
        failImpact: normalizeImpact(env.A11Y_FAIL_IMPACT, 'serious'),
    };
};

/**
 * Corre axe sobre la página activa.
 * @param {import('@playwright/test').Page} page
 * @param {{ tags?: string[] }} [options]
 * @returns {Promise<any[]>} violaciones crudas de axe
 */
const runAxe = async (page, { tags = DEFAULT_TAGS } = {}) => {
    const { AxeBuilder } = require('@axe-core/playwright');
    const results = await new AxeBuilder({ page }).withTags(tags).analyze();
    // axe abre una página en blanco en el mismo contexto y la cierra al terminar; el hook
    // de popups la toma como "página activa". Se vuelve a la página original.
    if (!page.isClosed()) session.setPage(page);
    return results.violations;
};

/**
 * Resume las violaciones: id, impacto, ayuda, cantidad de nodos y hasta 3 selectores.
 * @param {any[]} [violations]
 */
const summarize = (violations = []) =>
    violations.map((violation) => {
        const nodes = Array.isArray(violation.nodes) ? violation.nodes : [];
        return {
            id: String(violation.id ?? ''),
            impact: violation.impact ?? null,
            help: String(violation.help ?? ''),
            nodes: nodes.length,
            selectors: nodes
                .slice(0, MAX_SELECTORS)
                .map((/** @type {any} */ node) =>
                    Array.isArray(node.target) ? node.target.join(' ') : String(node.target ?? '')
                ),
        };
    });

/**
 * Violaciones cuyo impacto alcanza el umbral. Las que no traen impacto se ignoran.
 * @template {{ impact: string | null }} T
 * @param {T[]} items
 * @param {string} minImpact
 */
const failingViolations = (items, minImpact) => {
    const min = IMPACTS.indexOf(normalizeImpact(minImpact, 'serious'));
    return items.filter((item) => IMPACTS.indexOf(String(item.impact)) >= min);
};

/** @param {ReturnType<typeof summarize>} items */
const renderHtml = (items) => {
    if (items.length === 0) return '<p>Sin violaciones de accesibilidad.</p>';
    const rows = items
        .map(
            (item) =>
                `<tr><td>${escapeHtml(item.id)}</td><td>${escapeHtml(item.impact)}</td>` +
                `<td>${escapeHtml(item.help)}</td><td>${escapeHtml(item.nodes)}</td>` +
                `<td>${item.selectors.map((/** @type {string} */ s) => `<code>${escapeHtml(s)}</code>`).join('<br>')}</td></tr>`
        )
        .join('');
    return (
        '<table border="1" cellpadding="6" style="border-collapse:collapse;font-family:sans-serif;font-size:13px">' +
        '<thead><tr><th>Regla</th><th>Impacto</th><th>Ayuda</th><th>Nodos</th><th>Selectores</th></tr></thead>' +
        `<tbody>${rows}</tbody></table>`
    );
};

/** El adjunto nunca debe romper el test (p. ej. sin reporter activo en unit tests). */
const attachToAllure = async (/** @type {ReturnType<typeof summarize>} */ items) => {
    try {
        const allure = require('allure-js-commons');
        await allure.attachment('Accesibilidad (JSON)', JSON.stringify(items, null, 2), {
            contentType: 'application/json',
            fileExtension: '.json',
        });
        await allure.attachment('Accesibilidad (tabla)', renderHtml(items), {
            contentType: 'text/html',
            fileExtension: '.html',
        });
    } catch (error) {
        console.warn(
            `[a11y] no se pudo adjuntar al reporte Allure: ${error instanceof Error ? error.message : error}`
        );
    }
};

/**
 * Corre axe, adjunta el resultado a Allure y aplica el modo configurado.
 * @param {import('@playwright/test').Page} page
 * @param {{ tags?: string[], failImpact?: string, forceStrict?: boolean }} [options]
 *   forceStrict ignora A11Y_MODE (lo usa el step con impacto explícito).
 * @returns {Promise<ReturnType<typeof summarize>>}
 */
const checkAccessibility = async (page, { tags, failImpact, forceStrict = false } = {}) => {
    const config = readConfig();
    const items = summarize(await runAxe(page, { tags }));
    await attachToAllure(items);

    if (forceStrict || config.mode === 'strict') {
        const threshold = failImpact ?? config.failImpact;
        const failing = failingViolations(items, threshold);
        if (failing.length > 0) {
            const detalle = failing
                .map((item) => `${item.id} (${item.impact}, ${item.nodes} nodos)`)
                .join('; ');
            throw new Error(
                `Violaciones de accesibilidad con impacto ${threshold} o mayor: ${detalle}`
            );
        }
    } else if (items.length > 0) {
        console.warn(`[a11y] modo report: ${items.length} violaciones (no falla el escenario)`);
    }
    return items;
};

module.exports = {
    runAxe,
    summarize,
    readConfig,
    failingViolations,
    checkAccessibility,
    renderHtml,
    IMPACTS,
};
