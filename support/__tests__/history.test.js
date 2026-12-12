// @ts-nocheck -- usa resultados de Allure fabricados (fixtures) que no cumplen los tipos completos
const { test } = require('node:test');
const assert = require('node:assert/strict');
const fs = require('fs');
const os = require('os');
const path = require('path');
const {
    HISTORY_LIMIT,
    MIN_SAMPLES,
    SLOW_RATIO,
    SLOW_MIN_DELTA_MS,
    median,
    detectSlow,
    mergeHistory,
    readHistory,
    updateHistory,
    scenarioKey,
    scenarioFromAttempts,
    collectRuns,
} = require('../reporting/history');
const { renderPortal, collect, formatMs, renderSparkline } = require('../reporting/portal');

const tmp = () => fs.mkdtempSync(path.join(os.tmpdir(), 'history-'));
const meta = { repo: '', commit: '', branch: '', runNumber: '', runUrl: '' };

/** Escribe resultados fabricados: spec = { navegador: [[nombre, opciones]] } */
const fixture = (spec) => {
    const root = tmp();
    for (const [browser, results] of Object.entries(spec)) {
        const dir = path.join(root, `${browser}-reportes`, 'allure-results');
        fs.mkdirSync(dir, { recursive: true });
        results.forEach(([name, o = {}], i) => {
            const r = {
                uuid: `${i}-${o.start ?? 0}`,
                name,
                historyId: name,
                status: 'passed',
                start: 0,
                stop: 1000,
                labels: [],
                ...o,
            };
            fs.writeFileSync(path.join(dir, `${r.uuid}-result.json`), JSON.stringify(r));
        });
    }
    return root;
};

test('umbrales exportados', () => {
    assert.equal(HISTORY_LIMIT, 20);
    assert.equal(MIN_SAMPLES, 3);
    assert.equal(SLOW_RATIO, 1.5);
    assert.equal(SLOW_MIN_DELTA_MS, 3000);
});

test('median: impares, pares, desordenados y vacío', () => {
    assert.equal(median([3, 1, 2]), 2);
    assert.equal(median([4, 1, 2, 3]), 2.5);
    assert.equal(median([]), null);
});

test('detectSlow: necesita 3 muestras, 1.5x la mediana y más de 3 s de diferencia', () => {
    const base = [10_000, 10_000, 10_000];
    assert.equal(detectSlow(20_000, base).slow, true);
    assert.equal(detectSlow(20_000, base).deltaMs, 10_000);
    assert.equal(detectSlow(14_000, base).slow, false); // < 1.5x
    assert.equal(detectSlow(15_000, base).slow, false); // justo 1.5x: no supera
});

test('detectSlow: el umbral absoluto filtra el ruido de escenarios cortos', () => {
    // 1 s -> 2.9 s: casi 3x la mediana pero solo +1.9 s
    assert.equal(detectSlow(2900, [1000, 1000, 1000]).slow, false);
    assert.equal(detectSlow(4100, [1000, 1000, 1000]).slow, true);
});

test('detectSlow: con menos de 3 muestras no marca ni calcula delta', () => {
    assert.deepEqual(detectSlow(99_000, [1000, 1000]), {
        slow: false,
        medianMs: null,
        deltaMs: null,
    });
    assert.deepEqual(detectSlow(99_000), { slow: false, medianMs: null, deltaMs: null });
});

test('mergeHistory: agrega, respeta el tope y no muta la entrada', () => {
    const k = scenarioKey('A', 'chromium', 'escritorio');
    const prev = { [k]: Array.from({ length: 20 }, (_, i) => i + 1) };
    const copy = JSON.parse(JSON.stringify(prev));
    const run = { key: k, name: 'A', device: '', status: 'passed', durationMs: 999, attempts: 1 };
    const next = mergeHistory(prev, [run]);
    assert.equal(next[k].length, 20);
    assert.equal(next[k][19], 999);
    assert.equal(next[k][0], 2);
    assert.deepEqual(prev, copy);
});

test('mergeHistory: ignora fallos, crea escenarios nuevos', () => {
    const ok = { key: 'n', name: 'n', device: '', status: 'passed', durationMs: 5, attempts: 1 };
    const bad = { ...ok, key: 'f', status: 'failed' };
    const next = mergeHistory({}, [ok, bad]);
    assert.deepEqual(next, { n: [5] });
});

test('readHistory: archivo ausente, corrupto o con forma inválida empieza vacío', () => {
    const dir = tmp();
    assert.deepEqual(readHistory(path.join(dir, 'no.json')), {});
    assert.deepEqual(readHistory(undefined), {});
    const bad = path.join(dir, 'bad.json');
    fs.writeFileSync(bad, '{no es json');
    const warn = console.warn;
    /** @type {string[]} */
    const warns = [];
    console.warn = (m) => warns.push(String(m));
    try {
        assert.deepEqual(readHistory(bad), {});
    } finally {
        console.warn = warn;
    }
    assert.ok(warns.length >= 1);
    const odd = path.join(dir, 'odd.json');
    fs.writeFileSync(odd, JSON.stringify({ scenarios: { a: 'x', b: [1, 'z', -4, 7] } }));
    assert.deepEqual(readHistory(odd), { b: [1, 7] });
});

test('updateHistory: lee resultados + historial previo y escribe el nuevo', () => {
    const root = fixture({ chromium: [['Login', { start: 0, stop: 2500 }]] });
    const dir = tmp();
    const fileIn = path.join(dir, 'in.json');
    const fileOut = path.join(dir, 'sub', 'out.json');
    const key = scenarioKey('Login', 'chromium', '');
    fs.writeFileSync(fileIn, JSON.stringify({ scenarios: { [key]: [1000, 1100] } }));
    updateHistory(root, fileIn, fileOut);
    const out = JSON.parse(fs.readFileSync(fileOut, 'utf8'));
    assert.deepEqual(out.scenarios[key], [1000, 1100, 2500]);
});

test('scenarioFromAttempts: usa el intento final y cuenta los intentos', () => {
    const run = scenarioFromAttempts(
        [
            { name: 'X', status: 'failed', start: 0, stop: 50_000 },
            { name: 'X', status: 'passed', start: 60_000, stop: 62_000 },
        ],
        'firefox'
    );
    assert.equal(run.durationMs, 2000);
    assert.equal(run.attempts, 2);
    assert.equal(run.status, 'passed');
});

test('collectRuns: toma el dispositivo y separa claves por navegador', () => {
    const root = fixture({
        chromium: [['A', { labels: [{ name: 'device', value: 'iPhone 13' }] }]],
        firefox: [['A']],
    });
    const keys = collectRuns(root)
        .map((r) => r.key)
        .sort();
    assert.deepEqual(keys, ['chromium | iPhone 13 | A', 'firefox |  | A']);
});

test('portada: duraciones ordenadas de más lento a más rápido, con total y reintentos', () => {
    const root = fixture({
        chromium: [
            ['Rápido', { start: 0, stop: 800 }],
            ['Lento', { start: 0, stop: 12_400 }],
            ['Reintentado', { uuid: 'r1', status: 'failed', start: 0, stop: 30_000 }],
            ['Reintentado', { uuid: 'r2', start: 40_000, stop: 45_000 }],
        ],
    });
    const html = renderPortal(collect(root), meta);
    const order = ['Lento', 'Reintentado', 'Rápido'].map((n) => html.indexOf(`>${n}`));
    assert.ok(order.every((i) => i > 0) && order[0] < order[1] && order[1] < order[2]);
    assert.ok(html.includes('12,4 s'));
    assert.ok(html.includes('2 intentos'));
    assert.ok(html.includes('18,2 s en total'));
    assert.ok(!html.includes('lento +'));
});

test('portada: con historial marca el lento con texto y delta contra la mediana', () => {
    const root = fixture({
        chromium: [
            ['Checkout', { start: 0, stop: 20_000 }],
            ['Login', { start: 0, stop: 2_000 }],
        ],
    });
    const history = {
        [scenarioKey('Checkout', 'chromium', '')]: [8000, 10_000, 12_000],
        [scenarioKey('Login', 'chromium', '')]: [1000, 1000],
    };
    const html = renderPortal(collect(root, history), meta);
    assert.ok(html.includes('lento +10,0 s'));
    assert.ok(html.includes('mediana 10,0 s'));
    assert.equal(html.split('class="is-slow"').length - 1, 1);
    assert.ok(html.includes('role="img"')); // sparkline con aria-label
});

test('portada: escapa nombres maliciosos en la sección de duración', () => {
    const evil = '<script>alert(1)</script>"><img src=x onerror=a>';
    const root = fixture({
        chromium: [[evil, { labels: [{ name: 'device', value: '<b>d</b>' }] }]],
    });
    const html = renderPortal(collect(root), meta);
    assert.ok(!html.includes('<script>alert'));
    assert.ok(!html.includes('<img src=x'));
    assert.ok(!html.includes('<b>d</b>'));
    assert.ok(html.includes('&lt;script&gt;'));
});

test('formatMs y renderSparkline', () => {
    assert.equal(formatMs(450), '450 ms');
    assert.equal(formatMs(12_400), '12,4 s');
    assert.equal(formatMs(65_000), '1 min 05 s');
    assert.equal(renderSparkline([1000], 2000), '');
    assert.match(
        renderSparkline([1000, 2000, 3000], 2500),
        /role="img" aria-label="Tendencia de 4/
    );
});
