// @ts-nocheck
const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const os = require('node:os');
const path = require('node:path');
const { readA11yItems, buildA11y, countAcross } = require('../reporting/a11y-summary');
const { renderPortal } = require('../reporting/portal');

const ATTACHMENT = 'Accesibilidad (JSON)';

const tmp = () => fs.mkdtempSync(path.join(os.tmpdir(), 'a11y-sum-'));
const write = (dir, name, content) => fs.writeFileSync(path.join(dir, name), content);
const resultWith = (source, nested = true) =>
    nested
        ? { steps: [{ steps: [{ attachments: [{ name: ATTACHMENT, source }] }] }] }
        : { attachments: [{ name: ATTACHMENT, source }] };

test('lee el adjunto aunque esté dentro de un step anidado', () => {
    const dir = tmp();
    write(
        dir,
        'a-attachment.json',
        JSON.stringify([{ id: 'image-alt', impact: 'critical', help: 'Alt', nodes: 2 }])
    );
    assert.deepEqual(readA11yItems(resultWith('a-attachment.json'), dir), [
        { id: 'image-alt', impact: 'critical', help: 'Alt', nodes: 2 },
    ]);
    assert.equal(readA11yItems(resultWith('a-attachment.json', false), dir).length, 1);
});

test('sin adjunto devuelve null; limpio devuelve []', () => {
    const dir = tmp();
    write(dir, 'ok.json', '[]');
    assert.equal(readA11yItems({ steps: [] }, dir), null);
    assert.deepEqual(readA11yItems(resultWith('ok.json'), dir), []);
});

test('un adjunto corrupto o con ruta peligrosa se ignora', () => {
    const dir = tmp();
    write(dir, 'bad.json', '{no es json');
    assert.equal(readA11yItems(resultWith('bad.json'), dir), null);
    assert.equal(readA11yItems(resultWith('../../etc/passwd'), dir), null);
    assert.equal(readA11yItems(resultWith('a/b.json'), dir), null);
    assert.equal(readA11yItems(resultWith('no-existe.json'), dir), null);
});

test('normaliza datos inesperados: impacto desconocido, nodos no numéricos, textos largos', () => {
    const dir = tmp();
    write(
        dir,
        'x.json',
        JSON.stringify([
            { id: 'r', impact: 'rarísimo', help: 'h'.repeat(500), nodes: 'muchos' },
            null,
        ])
    );
    const [first, second] = readA11yItems(resultWith('x.json'), dir);
    assert.equal(first.impact, 'minor');
    assert.equal(first.nodes, 0);
    assert.equal(first.help.length, 200);
    assert.equal(second.id, '');
});

test('buildA11y: una regla por id, máximo de nodos, ordenada por impacto y nodos', () => {
    const summary = buildA11y([
        {
            scenario: 'A',
            items: [
                { id: 'color', impact: 'serious', help: 'c', nodes: 3 },
                { id: 'alt', impact: 'critical', help: 'a', nodes: 1 },
            ],
        },
        { scenario: 'B', items: [{ id: 'color', impact: 'serious', help: 'c', nodes: 18 }] },
    ]);
    assert.equal(summary.checked, 2);
    assert.deepEqual(
        summary.violations.map((v) => v.id),
        ['alt', 'color']
    );
    assert.equal(summary.violations[1].nodes, 18);
    assert.deepEqual(summary.violations[1].scenarios, ['A', 'B']);
    assert.equal(buildA11y([]), null);
    assert.deepEqual(buildA11y([{ scenario: 'A', items: [] }]), { checked: 1, violations: [] });
});

test('countAcross cuenta reglas únicas y críticas entre navegadores', () => {
    const a = buildA11y([
        { scenario: 'A', items: [{ id: 'alt', impact: 'critical', help: '', nodes: 1 }] },
    ]);
    const b = buildA11y([
        {
            scenario: 'A',
            items: [
                { id: 'alt', impact: 'critical', help: '', nodes: 2 },
                { id: 'link', impact: 'serious', help: '', nodes: 9 },
            ],
        },
    ]);
    assert.deepEqual(countAcross([{ a11y: a }, { a11y: b }, { a11y: null }]), {
        rules: 2,
        critical: 1,
    });
});

test('la portada muestra la sección y escapa lo que viene del adjunto', () => {
    const browser = {
        browser: 'chromium',
        total: 1,
        passed: 1,
        failed: 0,
        broken: 0,
        skipped: 0,
        healed: 0,
        flaky: 0,
        durationMs: 1000,
        failures: [],
        reportUrl: 'chromium/',
        scenarios: [],
        scenariosMs: 0,
        a11y: buildA11y([
            {
                scenario: 'X',
                items: [
                    {
                        id: '<img onerror=x>',
                        impact: 'critical',
                        help: '<script>1</script>',
                        nodes: 2,
                    },
                ],
            },
        ]),
    };
    const html = renderPortal([browser], {});
    assert.match(html, /id="a11y"/);
    assert.match(html, /Accesibilidad: 1 regla con violaciones \(1 crítica\)/);
    assert.ok(!html.includes('<script>1</script>'));
    assert.ok(!html.includes('<img onerror'));
});

test('sin chequeos de accesibilidad la portada no muestra la sección', () => {
    const browser = {
        browser: 'chromium',
        total: 1,
        passed: 1,
        failed: 0,
        broken: 0,
        skipped: 0,
        healed: 0,
        flaky: 0,
        durationMs: 1000,
        failures: [],
        reportUrl: 'chromium/',
        scenarios: [],
        scenariosMs: 0,
        a11y: null,
    };
    assert.ok(!renderPortal([browser], {}).includes('id="a11y"'));
});
