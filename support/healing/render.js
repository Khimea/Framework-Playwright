const { escapeHtml: esc } = require('../reporting/html');

/**
 * Sección HTML legible de los locators curados en un escenario, para el reporte
 * Allure. Muestra qué se rompió, con qué se reemplazó, el código sugerido y el
 * motivo del modelo.
 * @param {Array<{ name: string, original: string, healed: string, suggestion: string, reason: string, source: string, applied: boolean }>} events
 */
const renderHealHtml = (events) => `<!doctype html>
<meta charset="utf-8">
<style>
  body{font:14px/1.5 system-ui,sans-serif;margin:16px;color:#1f1a15}
  h3{margin:0 0 4px;font-size:15px}
  .note{color:#6b6054;margin:0 0 16px}
  article{border-left:4px solid #b45309;padding:4px 0 4px 12px;margin:0 0 20px}
  dt{font-size:11px;letter-spacing:.06em;text-transform:uppercase;color:#6b6054;margin-top:8px}
  dd{margin:2px 0 0}
  code{font:13px ui-monospace,Consolas,monospace;background:#f1ebe2;padding:1px 5px;word-break:break-all}
  .badge{font-size:11px;border:1px solid #b45309;color:#b45309;padding:0 6px;margin-left:6px}
</style>
<h3>Self-healing: ${events.length} locator${events.length === 1 ? '' : 'es'} curado${events.length === 1 ? '' : 's'}</h3>
<p class="note">El test pasó, pero un locator dejó de funcionar. Revisá cada cambio: un heal puede ocultar un bug real.</p>
${events
    .map(
        (e) => `<article>
  <h3>${esc(e.name)}<span class="badge">${esc(e.source)}${e.applied ? ' · aplicado' : ''}</span></h3>
  <dl>
    <dt>Locator roto</dt><dd><code>${esc(e.original)}</code></dd>
    <dt>Curado con</dt><dd><code>${esc(e.healed)}</code></dd>
    <dt>Para el código</dt><dd><code>${esc(e.suggestion)}</code></dd>
    <dt>Motivo del modelo</dt><dd>${esc(e.reason || 'sin motivo')}</dd>
  </dl>
</article>`
    )
    .join('\n')}`;

module.exports = { renderHealHtml };
