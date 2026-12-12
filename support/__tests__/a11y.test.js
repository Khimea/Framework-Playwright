// @ts-nocheck
const { test } = require('node:test');
const assert = require('node:assert/strict');
const { summarize, readConfig, failingViolations, renderHtml } = require('../a11y');

const violacion = (id, impact, targets) => ({
    id,
    impact,
    help: `ayuda ${id}`,
    nodes: targets.map((t) => ({ target: Array.isArray(t) ? t : [t] })),
});

test('summarize: id, impacto, ayuda, cantidad de nodos y hasta 3 selectores', () => {
    const [item] = summarize([violacion('color-contrast', 'serious', ['a', 'b', 'c', 'd', 'e'])]);
    assert.equal(item.id, 'color-contrast');
    assert.equal(item.impact, 'serious');
    assert.equal(item.help, 'ayuda color-contrast');
    assert.equal(item.nodes, 5);
    assert.deepEqual(item.selectors, ['a', 'b', 'c']);
});

test('summarize: une selectores anidados (iframes) y tolera entradas vacías', () => {
    const [item] = summarize([violacion('x', 'minor', [['#frame', '.btn']])]);
    assert.deepEqual(item.selectors, ['#frame .btn']);
    assert.deepEqual(summarize(), []);
    assert.equal(summarize([{ id: 'y' }])[0].nodes, 0);
});

test('readConfig: default es report con umbral serious', () => {
    assert.deepEqual(readConfig({}), { mode: 'report', failImpact: 'serious' });
});

test('readConfig: strict y umbral propio, sin importar mayúsculas', () => {
    assert.deepEqual(readConfig({ A11Y_MODE: 'STRICT', A11Y_FAIL_IMPACT: 'Critical' }), {
        mode: 'strict',
        failImpact: 'critical',
    });
});

test('readConfig: valores inválidos caen al default', () => {
    assert.deepEqual(readConfig({ A11Y_MODE: 'otro', A11Y_FAIL_IMPACT: 'grave' }), {
        mode: 'report',
        failImpact: 'serious',
    });
});

test('failingViolations: filtra por umbral de impacto', () => {
    const items = summarize([
        violacion('a', 'minor', ['x']),
        violacion('b', 'moderate', ['x']),
        violacion('c', 'serious', ['x']),
        violacion('d', 'critical', ['x']),
        violacion('e', null, ['x']),
    ]);
    assert.deepEqual(
        failingViolations(items, 'serious').map((i) => i.id),
        ['c', 'd']
    );
    assert.deepEqual(
        failingViolations(items, 'minor').map((i) => i.id),
        ['a', 'b', 'c', 'd']
    );
    assert.deepEqual(
        failingViolations(items, 'critical').map((i) => i.id),
        ['d']
    );
});

test('renderHtml: escapa lo que viene de la página', () => {
    const html = renderHtml(summarize([violacion('x', 'minor', ['<img onerror=1>'])]));
    assert.ok(!html.includes('<img'));
    assert.ok(html.includes('&lt;img'));
    assert.match(renderHtml([]), /Sin violaciones/);
});
