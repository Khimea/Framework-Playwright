/**
 * Junta los reportes de self-healing (uno por proceso) y los imprime como
 * Markdown. En CI se agrega a $GITHUB_STEP_SUMMARY para verlos en el run.
 * Uso: node support/healing/summary.js [carpeta]
 */
const fs = require('fs');
const path = require('path');

/** @param {string} dir */
const collect = (dir) => {
    if (!fs.existsSync(dir)) return [];
    return fs
        .readdirSync(dir)
        .filter((f) => /^report-\d+\.json$/.test(f))
        .flatMap((f) => JSON.parse(fs.readFileSync(path.join(dir, f), 'utf8')).events ?? []);
};

/**
 * Datos de la página o del modelo: se neutralizan los caracteres que rompen la
 * tabla o inyectan Markdown/HTML en el resumen del run.
 * @param {unknown} value
 */
const esc = (value) =>
    String(value ?? '')
        .replace(/[\r\n]+/g, ' ')
        .replace(/[|`<>]/g, (c) => `\\${c}`)
        .slice(0, 300);

/** @param {any[]} events */
const toMarkdown = (events) => {
    if (events.length === 0) return '### Self-healing\n\nNingún locator necesitó curarse.\n';
    const rows = events.map(
        (e) =>
            `| ${esc(e.name)} | ${esc(e.original)} | ${esc(e.healed)} | ${esc(e.source)} | ${esc(e.reason)} |`
    );
    return [
        `### Self-healing: ${events.length} locator(es) curado(s)`,
        '',
        'Revisá cada cambio: un heal puede ocultar un bug real. Sugerencia de código en `output/healing/`.',
        '',
        '| Locator | Original | Curado | Origen | Motivo |',
        '|---|---|---|---|---|',
        ...rows,
        '',
    ].join('\n');
};

if (require.main === module) {
    process.stdout.write(toMarkdown(collect(process.argv[2] || 'output/healing')));
}

module.exports = { collect, toMarkdown };
