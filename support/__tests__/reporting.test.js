// @ts-nocheck -- usa resultados de Allure fabricados (fixtures) que no cumplen los tipos completos
const { test } = require('node:test');
const assert = require('node:assert/strict');
const fs = require('fs');
const os = require('os');
const path = require('path');
const { escapeHtml } = require('../reporting/html');
const {
    buildEnvironment,
    buildExecutor,
    toProperties,
    labelsToParameters,
    enrich,
    CATEGORIES,
} = require('../reporting/enrich');
const { summarizeBrowser, collect, renderPortal, formatDuration } = require('../reporting/portal');
const { renderHealHtml } = require('../healing/render');

const tmp = () => fs.mkdtempSync(path.join(os.tmpdir(), 'reporting-'));

/** Escribe un *-result.json de Allure fabricado. */
const writeResult = (dir, name, o = {}) => {
    const result = {
        uuid: `${name}-${o.start ?? 0}`,
        name,
        historyId: o.historyId ?? name,
        status: 'passed',
        start: 1000,
        stop: 2000,
        labels: [],
        parameters: [],
        ...o,
    };
    fs.writeFileSync(path.join(dir, `${result.uuid}-result.json`), JSON.stringify(result));
};

const fixture = (spec) => {
    const root = tmp();
    for (const [browser, results] of Object.entries(spec)) {
        const dir = path.join(root, `${browser}-reportes`, 'allure-results');
        fs.mkdirSync(dir, { recursive: true });
        results.forEach(([name, o]) => writeResult(dir, name, o));
    }
    return root;
};

test('escapeHtml neutraliza etiquetas, comillas y &', () => {
    assert.equal(
        escapeHtml(`<img src="x" onerror='a'>&`),
        '&lt;img src=&quot;x&quot; onerror=&#39;a&#39;&gt;&amp;'
    );
    assert.equal(escapeHtml(null), '');
});

test('enrich: el entorno refleja navegador, healing y commit', () => {
    const env = buildEnvironment(
        {
            HEALING: 'true',
            HEALING_PROVIDER: 'openai',
            DEVICE: 'MobileChrome',
            GITHUB_SHA: 'abcdef1234567890',
        },
        { browser: 'webkit' }
    );
    assert.equal(env.Navegador, 'webkit');
    assert.equal(env.Dispositivo, 'MobileChrome');
    assert.match(env.SelfHealing, /activo \(openai\)/);
    assert.equal(env.Commit, 'abcdef1234');
    assert.match(toProperties(env), /^Navegador=webkit$/m);
});

test('enrich: executor de GitHub Actions trae el link del run; local no', () => {
    const ci = buildExecutor({
        GITHUB_ACTIONS: 'true',
        GITHUB_REPOSITORY: 'o/r',
        GITHUB_RUN_ID: '99',
        GITHUB_RUN_NUMBER: '7',
        GITHUB_WORKFLOW: 'Regresión',
    });
    assert.equal(ci.type, 'github');
    assert.equal(ci.buildUrl, 'https://github.com/o/r/actions/runs/99');
    assert.equal(buildExecutor({}).type, 'local');
});

test('enrich: las categorías van de lo específico a lo general y terminan con las de Allure', () => {
    const names = CATEGORIES.map((c) => c.name);
    assert.ok(names.indexOf('Locator curado (revisar)') < names.indexOf('Defectos del producto'));
    assert.ok(names.indexOf('Locator roto o ambiguo') < names.indexOf('Aserción fallida'));
    assert.deepEqual(names.slice(-2), ['Defectos del producto', 'Defectos del test']);
    for (const c of CATEGORIES) assert.ok(c.matchedStatuses.length > 0);
});

test('enrich: pasa los labels navegador/dispositivo a parámetros y deja el resto', () => {
    const dir = tmp();
    writeResult(dir, 'a', {
        labels: [
            { name: 'browser', value: 'firefox' },
            { name: 'device', value: 'escritorio' },
            { name: 'epic', value: 'Compras' },
        ],
    });
    assert.equal(labelsToParameters(dir), 1);
    const r = JSON.parse(fs.readFileSync(path.join(dir, fs.readdirSync(dir)[0]), 'utf8'));
    assert.deepEqual(
        r.parameters.map((p) => [p.name, p.value]),
        [
            ['Navegador', 'firefox'],
            ['Dispositivo', 'escritorio'],
        ]
    );
    assert.deepEqual(r.labels, [{ name: 'epic', value: 'Compras' }]);
    assert.equal(labelsToParameters(dir), 0); // idempotente
    enrich(dir, {});
    for (const f of ['environment.properties', 'executor.json', 'categories.json']) {
        assert.ok(fs.existsSync(path.join(dir, f)), f);
    }
});

test('portada: cuenta el último intento y marca como intermitente al que pasó tras fallar', () => {
    const root = fixture({
        chromium: [
            ['ok', {}],
            ['flaky', { historyId: 'f', status: 'failed', start: 1000, stop: 1500 }],
            ['flaky', { historyId: 'f', status: 'passed', start: 2000, stop: 3000 }],
            ['sanado', { labels: [{ name: 'tag', value: 'self-healed' }] }],
            ['roto', { status: 'failed', statusDetails: { message: 'Boom\nstack...' } }],
        ],
    });
    const s = summarizeBrowser(path.join(root, 'chromium-reportes', 'allure-results'), 'chromium');
    assert.equal(s.total, 4);
    assert.equal(s.passed, 3);
    assert.equal(s.failed, 1);
    assert.equal(s.flaky, 1);
    assert.equal(s.healed, 1);
    assert.deepEqual(s.failures, [{ name: 'roto', message: 'Boom' }]);
    assert.equal(s.durationMs, 2000);
});

test('portada: ordena chromium, firefox, webkit y detecta cada navegador', () => {
    const root = fixture({ webkit: [['a', {}]], chromium: [['a', {}]], firefox: [['a', {}]] });
    assert.deepEqual(
        collect(root).map((b) => b.browser),
        ['chromium', 'firefox', 'webkit']
    );
    assert.deepEqual(collect(path.join(root, 'no-existe')), []);
});

test('portada: estado en verde, con fallos y sin resultados', () => {
    const base = {
        total: 3,
        passed: 3,
        failed: 0,
        broken: 0,
        skipped: 0,
        healed: 0,
        flaky: 0,
        durationMs: 5000,
        failures: [],
    };
    const green = renderPortal([{ browser: 'chromium', reportUrl: 'chromium/', ...base }], {});
    assert.match(green, /Todo en verde/);
    assert.match(green, /data-state="pass"/);

    const red = renderPortal(
        [
            { browser: 'chromium', reportUrl: 'chromium/', ...base },
            {
                browser: 'firefox',
                reportUrl: 'firefox/',
                ...base,
                passed: 2,
                failed: 1,
                failures: [{ name: 'X', message: 'm' }],
            },
        ],
        {}
    );
    assert.match(red, /1 fallo en 1 navegador/);
    assert.match(red, /Ver los fallos en firefox/); // el CTA lleva al navegador que falló

    const none = renderPortal([], {});
    assert.match(none, /Sin resultados/);
    assert.match(none, /No se encontraron resultados/);
});

test('portada: escapa nombres y mensajes que vienen de los resultados', () => {
    const html = renderPortal(
        [
            {
                browser: 'chromium',
                reportUrl: 'chromium/',
                total: 1,
                passed: 0,
                failed: 1,
                broken: 0,
                skipped: 0,
                healed: 0,
                flaky: 0,
                durationMs: 0,
                failures: [{ name: '<b>x</b>', message: '<script>alert(1)</script>' }],
            },
        ],
        { repo: '<i>r</i>' }
    );
    assert.ok(!html.includes('<script>alert'));
    assert.ok(!html.includes('<b>x</b>'));
    assert.ok(!html.includes('<i>r</i>'));
});

test('formatDuration', () => {
    assert.equal(formatDuration(0), '—');
    assert.equal(formatDuration(24_000), '24 s');
    assert.equal(formatDuration(71_000), '1 min 11 s');
});

test('heal: la evidencia HTML escapa los datos del modelo', () => {
    const html = renderHealHtml([
        {
            name: 'cart.x',
            original: "getByRole('button')",
            healed: 'h',
            suggestion: 's',
            reason: '<script>1</script>',
            source: 'model',
            applied: false,
        },
    ]);
    assert.match(html, /Self-healing: 1 locator curado/);
    assert.ok(!html.includes('<script>1</script>'));
});

test('portada: ignora carpetas con nombres peligrosos y escapa el href', () => {
    const root = fixture({ chromium: [['a', {}]] });
    for (const name of ['a b', '.oculto', 'x.y', 'jav(1)script']) {
        const dir = path.join(root, `${name}-reportes`, 'allure-results');
        fs.mkdirSync(dir, { recursive: true });
        writeResult(dir, 'x', {});
    }
    assert.deepEqual(
        collect(root).map((b) => b.browser),
        ['chromium']
    );
});

test('portada y enrich: un resultado corrupto se omite sin tumbar el resto', () => {
    const root = fixture({ chromium: [['ok', {}]] });
    const dir = path.join(root, 'chromium-reportes', 'allure-results');
    fs.writeFileSync(path.join(dir, 'roto-result.json'), '{ no es json');
    assert.equal(summarizeBrowser(dir, 'chromium').total, 1);
    assert.doesNotThrow(() => enrich(dir, {}));
});

test('portada: dos intentos que pasaron no son intermitentes', () => {
    const root = fixture({
        chromium: [
            ['a', { historyId: 'h', start: 1000, stop: 1500 }],
            ['a', { historyId: 'h', start: 2000, stop: 3000 }],
        ],
    });
    const s = summarizeBrowser(path.join(root, 'chromium-reportes', 'allure-results'), 'chromium');
    assert.equal(s.flaky, 0);
});

test('enrich: un CR suelto no puede inyectar otra propiedad', () => {
    const text = toProperties({ URL: 'https://x\rClave=valor' });
    assert.equal(text.split('\n').filter(Boolean).length, 1);
    assert.ok(!text.includes('\r'));
});

test('el entorno del reporte incluye el ambiente y la URL efectiva', () => {
    const conEnv = buildEnvironment({ ENV: 'qa' });
    assert.equal(conEnv.Ambiente, 'qa');
    assert.match(conEnv.URL, /^https?:\/\//); // la baseUrl de data/environments/qa.json
    const explicita = buildEnvironment({ ENV: 'qa', WEB_URL: 'https://mi-sitio.test/' });
    assert.equal(explicita.URL, 'https://mi-sitio.test/'); // WEB_URL gana
    const sinNada = buildEnvironment({});
    assert.equal(sinNada.Ambiente, 'default');
    assert.equal(sinNada.URL, 'no definida');
});
