/**
 * Portada de reportes: una página estática que resume el estado de cada
 * navegador de un vistazo y enlaza a su reporte Allure completo.
 *
 * Uso: node support/reporting/portal.js <carpeta-resultados> <carpeta-sitio> [historial]
 *   <carpeta-resultados>/<navegador>-reportes/allure-results/*-result.json
 *   <carpeta-sitio>/index.html   (y <carpeta-sitio>/<navegador>/ con cada reporte)
 *   [historial]  performance-history.json de corridas anteriores (opcional). Sin él, la
 *                portada muestra las duraciones pero no marca escenarios lentos.
 */
const fs = require('fs');
const path = require('path');
const { escapeHtml: esc } = require('./html');
const {
    readHistory,
    loadAttempts,
    scenarioFromAttempts,
    detectSlow,
    median,
    MIN_SAMPLES,
    SLOW_RATIO,
    SLOW_MIN_DELTA_MS,
} = require('./history');

const { readA11yItems, buildA11y, countAcross } = require('./a11y-summary');

const BROWSER_ORDER = ['chromium', 'firefox', 'webkit'];
// El nombre del navegador sale del nombre de una carpeta y termina en un href:
// solo se aceptan nombres simples (nada de esquemas como javascript:, ni rutas).
const SAFE_BROWSER = /^([a-z0-9][a-z0-9_-]*)-reportes$/i;
const ICONS = {
    pass: '<svg viewBox="0 0 20 20" aria-hidden="true" fill="none" stroke="currentColor" stroke-width="2.2" stroke-linecap="square"><path d="M4 10.5l4 4 8-9"/></svg>',
    fail: '<svg viewBox="0 0 20 20" aria-hidden="true" fill="none" stroke="currentColor" stroke-width="2.2" stroke-linecap="square"><path d="M5 5l10 10M15 5L5 15"/></svg>',
};

/**
 * @typedef {{
 *   browser: string, total: number, passed: number, failed: number, broken: number,
 *   skipped: number, healed: number, flaky: number, durationMs: number,
 *   failures: Array<{ name: string, message: string }>, reportUrl: string,
 *   scenarios: Scenario[], scenariosMs: number,
 *   a11y: import('./a11y-summary').A11ySummary | null
 * }} BrowserSummary
 */

/**
 * @typedef {import('./history').ScenarioRun & {
 *   slow: boolean, medianMs: number | null, deltaMs: number | null, samples: number[]
 * }} Scenario
 */

/**
 * Resume los resultados de Allure de un navegador. Si un escenario se reintentó
 * (mismo historyId), cuenta el último intento y marca el escenario como flaky
 * cuando pasó después de haber fallado.
 * @param {string} resultsDir carpeta con los *-result.json
 * @param {string} browser
 * @param {Record<string, number[]>} [history] duraciones previas por escenario
 * @returns {BrowserSummary}
 */
const summarizeBrowser = (resultsDir, browser, history = {}) => {
    const byTest = loadAttempts(resultsDir); // un resultado corrupto se omite y no tumba la portada

    /** @type {BrowserSummary} */
    const summary = {
        browser,
        total: 0,
        passed: 0,
        failed: 0,
        broken: 0,
        skipped: 0,
        healed: 0,
        flaky: 0,
        durationMs: 0,
        failures: [],
        reportUrl: `${encodeURIComponent(browser)}/`,
        scenarios: [],
        scenariosMs: 0,
        a11y: null,
    };
    /** @type {Array<{ scenario: string, items: import('./a11y-summary').A11yItem[] }>} */
    const a11yEntries = [];
    let first = Infinity;
    let last = 0;

    for (const attempts of byTest.values()) {
        attempts.sort((a, b) => (a.start ?? 0) - (b.start ?? 0));
        const final = attempts[attempts.length - 1];
        summary.total++;
        const status = ['passed', 'failed', 'broken', 'skipped'].includes(final.status)
            ? final.status
            : 'broken';
        summary[/** @type {'passed'|'failed'|'broken'|'skipped'} */ (status)]++;
        // intermitente: pasó, pero antes hubo un intento que no pasó
        if (status === 'passed' && attempts.slice(0, -1).some((a) => a.status !== 'passed')) {
            summary.flaky++;
        }
        if (
            final.labels?.some(
                (/** @type {any} */ l) => l.name === 'tag' && l.value === 'self-healed'
            )
        ) {
            summary.healed++;
        }
        if (status === 'failed' || status === 'broken') {
            summary.failures.push({
                name: final.name,
                message: String(final.statusDetails?.message ?? '')
                    .split('\n')[0]
                    .slice(0, 240),
            });
        }
        const a11yItems = readA11yItems(final, resultsDir);
        if (a11yItems) a11yEntries.push({ scenario: String(final.name ?? ''), items: a11yItems });
        // duración del intento final; solo los que pasaron se comparan con el historial
        const run = scenarioFromAttempts(attempts, browser);
        const samples = history[run.key] ?? [];
        const verdict = run.status === 'passed' ? detectSlow(run.durationMs, samples) : null;
        summary.scenarios.push({
            ...run,
            slow: verdict?.slow ?? false,
            medianMs: verdict?.medianMs ?? null,
            deltaMs: verdict?.deltaMs ?? null,
            samples,
        });
        summary.scenariosMs += run.durationMs;
        for (const a of attempts) {
            if (a.start) first = Math.min(first, a.start);
            if (a.stop) last = Math.max(last, a.stop);
        }
    }
    summary.a11y = buildA11y(a11yEntries);
    summary.durationMs = last > first ? last - first : 0;
    summary.scenarios.sort((a, b) => b.durationMs - a.durationMs || a.name.localeCompare(b.name));
    return summary;
};

/**
 * Busca los navegadores que dejaron resultados en <root>/<navegador>-reportes/allure-results.
 * @param {string} root
 * @param {Record<string, number[]>} [history]
 * @returns {BrowserSummary[]}
 */
const collect = (root, history = {}) => {
    if (!fs.existsSync(root)) return [];
    return fs
        .readdirSync(root)
        .map((dir) => SAFE_BROWSER.exec(dir)?.[1])
        .filter((b) => b && fs.existsSync(path.join(root, `${b}-reportes`, 'allure-results')))
        .map((b) =>
            summarizeBrowser(
                path.join(root, `${b}-reportes`, 'allure-results'),
                /** @type {string} */ (b),
                history
            )
        )
        .sort((a, b) => {
            const ia = BROWSER_ORDER.indexOf(a.browser);
            const ib = BROWSER_ORDER.indexOf(b.browser);
            return (
                (ia === -1 ? 99 : ia) - (ib === -1 ? 99 : ib) || a.browser.localeCompare(b.browser)
            );
        });
};

/** @param {number} ms */
const formatDuration = (ms) => {
    if (!ms) return '—';
    const s = Math.round(ms / 1000);
    return s < 60 ? `${s} s` : `${Math.floor(s / 60)} min ${s % 60} s`;
};

/**
 * Duración de un escenario con precisión de décimas (la de la corrida usa segundos).
 * @param {number} ms
 */
const formatMs = (ms) => {
    if (!Number.isFinite(ms) || ms < 0) return '—';
    if (ms < 1000) return `${Math.round(ms)} ms`;
    if (ms < 60_000) return `${(ms / 1000).toFixed(1).replace('.', ',')} s`;
    const s = Math.round(ms / 1000);
    return `${Math.floor(s / 60)} min ${String(s % 60).padStart(2, '0')} s`;
};

/**
 * Mini gráfico de tendencia: SVG inline, sin librerías. Devuelve '' si hay pocas muestras.
 * @param {number[]} samples duraciones previas
 * @param {number} current duración de esta corrida
 */
const renderSparkline = (samples, current) => {
    if (samples.length < 2) return '';
    const points = [...samples, current];
    const max = Math.max(...points);
    const min = Math.min(...points);
    const span = max - min || 1;
    const w = 96;
    const h = 24;
    const xy = points.map((v, i) => [
        (2 + (i / (points.length - 1)) * (w - 4)).toFixed(1),
        (h - 3 - ((v - min) / span) * (h - 6)).toFixed(1),
    ]);
    const last = xy[xy.length - 1];
    const label = `Tendencia de ${points.length} ejecuciones: mediana ${formatMs(/** @type {number} */ (median(samples)))}, última ${formatMs(current)}`;
    return `<svg class="spark" viewBox="0 0 ${w} ${h}" role="img" aria-label="${esc(label)}"><polyline points="${xy.map((p) => p.join(',')).join(' ')}" fill="none" stroke="currentColor" stroke-width="1.5" stroke-linejoin="round"/><circle cx="${last[0]}" cy="${last[1]}" r="2.5" fill="currentColor"/></svg>`;
};

/** @param {number} n @param {string} one @param {string} many */
const plural = (n, one, many) => `${n} ${n === 1 ? one : many}`;

/** @param {NodeJS.ProcessEnv} env */
const readMeta = (env) => {
    const server = env.GITHUB_SERVER_URL || 'https://github.com';
    return {
        repo: env.GITHUB_REPOSITORY || '',
        commit: (env.GITHUB_SHA || '').slice(0, 7),
        branch: env.GITHUB_REF_NAME || '',
        runNumber: env.GITHUB_RUN_NUMBER || '',
        runUrl:
            env.GITHUB_REPOSITORY && env.GITHUB_RUN_ID
                ? `${server}/${env.GITHUB_REPOSITORY}/actions/runs/${env.GITHUB_RUN_ID}`
                : '',
    };
};

/** @param {BrowserSummary} b */
const renderPerf = (b) => {
    if (!b.scenarios?.length) return '';
    const slowCount = b.scenarios.filter((sc) => sc.slow).length;
    const items = b.scenarios
        .map((sc) => {
            const delta =
                sc.slow && sc.deltaMs !== null
                    ? `<span class="slow">lento +${esc(formatMs(sc.deltaMs))}</span>`
                    : '';
            const retry =
                sc.attempts > 1
                    ? `<span class="retry">${esc(plural(sc.attempts, 'intento', 'intentos'))}</span>`
                    : '';
            const vs =
                sc.medianMs !== null
                    ? `<span class="median">mediana ${esc(formatMs(sc.medianMs))}</span>`
                    : '';
            return `<li${sc.slow ? ' class="is-slow"' : ''}>
        <span class="sc-name">${esc(sc.name)}${sc.device ? ` <span class="tag">${esc(sc.device)}</span>` : ''}</span>
        <span class="sc-meta">${delta}${retry}${vs}</span>
        <span class="sc-trend">${renderSparkline(sc.samples, sc.durationMs)}</span>
        <span class="sc-time num">${esc(formatMs(sc.durationMs))}</span>
      </li>`;
        })
        .join('\n      ');
    return `<div class="perf">
      <div class="perf-head"><h3>${esc(b.browser)}</h3><span class="perf-total num">${esc(formatMs(b.scenariosMs))} en total${slowCount ? ` · <span class="slow">${esc(plural(slowCount, 'lento', 'lentos'))}</span>` : ''}</span></div>
      <ol class="perf-list" aria-label="Escenarios de ${esc(b.browser)} por duración">
      ${items}
      </ol>
    </div>`;
};

const IMPACT_LABEL = {
    critical: 'crítica',
    serious: 'seria',
    moderate: 'moderada',
    minor: 'menor',
};

/** @param {BrowserSummary} b */
const renderA11yBrowser = (b) => {
    const a = b.a11y;
    if (!a) return '';
    const head = `<div class="perf-head"><h3>${esc(b.browser)}</h3><span class="perf-total num">${esc(plural(a.checked, 'escenario revisado', 'escenarios revisados'))} · ${
        a.violations.length
            ? esc(plural(a.violations.length, 'regla con violaciones', 'reglas con violaciones'))
            : 'sin violaciones'
    }</span></div>`;
    if (!a.violations.length) return `<div class="perf">${head}</div>`;
    const items = a.violations
        .map(
            (v) => `<li class="impact-${esc(v.impact)}">
        <span class="impact">${esc(IMPACT_LABEL[/** @type {keyof typeof IMPACT_LABEL} */ (v.impact)] ?? v.impact)}</span>
        <span class="a11y-rule"><code>${esc(v.id)}</code> ${esc(v.help)}</span>
        <span class="a11y-nodes num">${esc(plural(v.nodes, 'nodo', 'nodos'))}</span>
      </li>`
        )
        .join('\n      ');
    return `<div class="perf">${head}
      <ol class="perf-list a11y-list" aria-label="Violaciones de accesibilidad en ${esc(b.browser)}">
      ${items}
      </ol>
    </div>`;
};

/**
 * @param {BrowserSummary[]} browsers
 * @param {ReturnType<typeof readMeta>} meta
 * @param {Date} [now]
 */
const renderPortal = (browsers, meta, now = new Date()) => {
    const css = fs.readFileSync(path.join(__dirname, 'portal.css'), 'utf8');
    const total = browsers.reduce((n, b) => n + b.total, 0);
    const passed = browsers.reduce((n, b) => n + b.passed, 0);
    const bad = browsers.filter((b) => b.failed + b.broken > 0);
    const healed = browsers.reduce((n, b) => n + b.healed, 0);
    const flaky = browsers.reduce((n, b) => n + b.flaky, 0);
    const state = total === 0 ? 'none' : bad.length > 0 ? 'fail' : 'pass';

    const failedScenarios = browsers.reduce((n, b) => n + b.failed + b.broken, 0);
    const headline =
        state === 'none'
            ? 'Sin resultados'
            : state === 'pass'
              ? 'Todo en verde'
              : `${plural(failedScenarios, 'fallo', 'fallos')} en ${plural(bad.length, 'navegador', 'navegadores')}`;
    const lede =
        state === 'none'
            ? 'Todavía no hay resultados para mostrar. Cuando corra la regresión van a aparecer acá.'
            : `${plural(total, 'escenario ejecutado', 'escenarios ejecutados')} en ${plural(browsers.length, 'navegador', 'navegadores')}` +
              `${healed ? `, ${plural(healed, 'curado', 'curados')} por self-healing` : ''}` +
              `${flaky ? `, ${plural(flaky, 'intermitente', 'intermitentes')}` : ''}.`;

    const target = bad[0] ?? browsers[0];
    const cta = target
        ? `<a class="cta" href="${esc(target.reportUrl)}">${esc(state === 'fail' ? `Ver los fallos en ${target.browser}` : `Abrir el reporte de ${target.browser}`)} <span aria-hidden="true">→</span></a>`
        : '';

    const rows = browsers
        .map((b) => {
            const ok = b.failed + b.broken === 0;
            const pct = (/** @type {number} */ n) =>
                b.total ? ((n / b.total) * 100).toFixed(2) : '0';
            return `<tr>
  <td data-label="Navegador"><span class="browser">${esc(b.browser)}</span></td>
  <td data-label="Resultado"><span class="state ${ok ? 'pass' : 'fail'}">${ok ? ICONS.pass : ICONS.fail}${ok ? 'Pasó' : 'Falló'}</span></td>
  <td data-label="Escenarios"><div class="count"><span class="num">${b.passed}/${b.total}</span><div class="bar" aria-hidden="true"><i class="p" style="width:${pct(b.passed)}%"></i><i class="f" style="width:${pct(b.failed + b.broken)}%"></i><i class="s" style="width:${pct(b.skipped)}%"></i></div></div></td>
  <td data-label="Curados" class="num">${b.healed}</td>
  <td data-label="Intermitentes" class="num">${b.flaky}</td>
  <td data-label="Duración" class="num">${esc(formatDuration(b.durationMs))}</td>
  <td data-label="Reporte"><a class="open" href="${esc(b.reportUrl)}">Abrir<span class="visually-hidden"> el reporte de ${esc(b.browser)}</span><span aria-hidden="true">→</span></a></td>
</tr>`;
        })
        .join('\n');

    const failures = bad.length
        ? `<div class="callout fail">
  <h2>Escenarios con fallos</h2>
  ${bad
      .flatMap((b) =>
          b.failures.map(
              (f) => `<details>
    <summary>${esc(f.name)} <span class="tag">${esc(b.browser)}</span></summary>
    <pre>${esc(f.message || 'Sin mensaje de error')}</pre>
  </details>`
          )
      )
      .join('\n  ')}
</div>`
        : '';

    const heal = healed
        ? `<div class="callout">
  <h2>Self-healing</h2>
  <p>${plural(healed, 'escenario pasó', 'escenarios pasaron')} gracias a un locator curado por el modelo. Un heal puede ocultar un bug real: filtrá por el tag <code>self-healed</code> en el reporte y revisá cada cambio.</p>
</div>`
        : '';

    const perf = browsers.some((b) => b.scenarios?.length)
        ? `<section id="performance" aria-labelledby="perf-title">
    <h2 id="perf-title">Duración por escenario</h2>
    <p class="perf-note">De más lento a más rápido. Un escenario se marca <strong>lento</strong> si supera ${SLOW_RATIO}× la mediana de sus últimas ejecuciones y la diferencia pasa los ${SLOW_MIN_DELTA_MS / 1000} s (hacen falta ${MIN_SAMPLES} ejecuciones previas).</p>
    ${browsers.map(renderPerf).join('\n    ')}
  </section>`
        : '';

    const a11yTotals = countAcross(browsers);
    const a11yNote = a11yTotals.rules
        ? `<p class="a11y-note"><a href="#a11y">Accesibilidad: ${esc(plural(a11yTotals.rules, 'regla con violaciones', 'reglas con violaciones'))}${a11yTotals.critical ? ` (${esc(plural(a11yTotals.critical, 'crítica', 'críticas'))})` : ''}</a></p>`
        : '';
    const a11ySection = browsers.some((b) => b.a11y)
        ? `<section id="a11y" aria-labelledby="a11y-title">
    <h2 id="a11y-title">Accesibilidad</h2>
    <p class="perf-note">Resultado del chequeo con axe-core (WCAG 2 A y AA). En modo <code>report</code> no hace fallar el escenario, por eso se muestra acá. axe detecta solo una parte de los problemas: no reemplaza una revisión manual.</p>
    ${browsers.map(renderA11yBrowser).join('\n    ')}
  </section>`
        : '';

    const metaBits = [
        meta.repo && esc(meta.repo),
        meta.runNumber && `run #${esc(meta.runNumber)}`,
        meta.branch && esc(meta.branch),
        meta.commit && esc(meta.commit),
    ].filter(Boolean);

    return `<!doctype html>
<html lang="es">
<head>
<meta charset="utf-8">
<meta name="viewport" content="width=device-width, initial-scale=1">
<meta name="color-scheme" content="dark light">
<title>Estado de las pruebas · Framework-Playwright</title>
<link rel="preconnect" href="https://fonts.googleapis.com">
<link rel="preconnect" href="https://fonts.gstatic.com" crossorigin>
<link rel="stylesheet" href="https://fonts.googleapis.com/css2?family=Fira+Code:wght@400;500;600&family=Fira+Sans:wght@400;500;600&display=swap">
<style>
${css}
</style>
</head>
<body>
<a class="skip" href="#browsers">Saltar a los resultados</a>
<header class="top"><div class="wrap"><span class="brand">framework-playwright</span><span>${metaBits.join(' · ') || 'ejecución local'}</span></div></header>
<main class="wrap">
  <div class="hero" data-state="${state}">
    <div>
      <p class="eyebrow">Regresión · ${esc(now.toISOString().slice(0, 16).replace('T', ' '))} UTC</p>
      <h1>${esc(headline)}</h1>
      <p class="lede">${esc(lede)}</p>
      ${cta}
      ${a11yNote}
    </div>
    <p class="figure" role="img" aria-label="${passed} de ${total} escenarios pasaron"><span class="big">${passed}</span><span class="of">de ${total} escenarios pasaron</span></p>
  </div>
  <section id="browsers" aria-labelledby="browsers-title">
    <h2 id="browsers-title">Por navegador</h2>
    ${
        browsers.length
            ? `<table>
      <caption class="visually-hidden">Resultados de la regresión por navegador</caption>
      <thead><tr><th scope="col">Navegador</th><th scope="col">Resultado</th><th scope="col">Escenarios</th><th scope="col">Curados</th><th scope="col">Intermitentes</th><th scope="col">Duración</th><th scope="col">Reporte</th></tr></thead>
      <tbody>
${rows}
      </tbody>
    </table>`
            : '<p class="empty">No se encontraron resultados de ningún navegador.</p>'
    }
    ${failures}
    ${heal}
  </section>
  ${perf}
  ${a11ySection}
</main>
<footer><div class="wrap"><span>Generado por el workflow de regresión</span>${meta.runUrl ? `<a href="${esc(meta.runUrl)}">Ver el run en GitHub Actions</a>` : ''}</div></footer>
</body>
</html>
`;
};

if (require.main === module) {
    const [resultsRoot = 'results', siteDir = 'site', historyFile] = process.argv.slice(2);
    const browsers = collect(resultsRoot, readHistory(historyFile));
    fs.mkdirSync(siteDir, { recursive: true });
    fs.writeFileSync(
        path.join(siteDir, 'index.html'),
        renderPortal(browsers, readMeta(process.env))
    );
    console.log(
        `Portada generada en ${path.join(siteDir, 'index.html')} (${browsers.length} navegador(es))`
    );
}

module.exports = {
    summarizeBrowser,
    collect,
    renderPortal,
    readMeta,
    formatDuration,
    formatMs,
    renderSparkline,
};
