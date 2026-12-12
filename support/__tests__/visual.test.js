// @ts-nocheck
const { test } = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const os = require('node:os');
const path = require('node:path');
const { PNG } = require('pngjs');
const {
    compareScreenshot,
    compareImages,
    assertValidName,
    readMaxDiffRatio,
    projectId,
} = require('../visual');

/** PNG sólido de w x h; `paint` pinta los primeros n píxeles de otro color. */
const png = (w, h, { color = [255, 255, 255], paint = 0 } = {}) => {
    const img = new PNG({ width: w, height: h });
    for (let i = 0; i < w * h; i++) {
        const c = i < paint ? [0, 0, 0] : color;
        img.data.set([c[0], c[1], c[2], 255], i * 4);
    }
    return PNG.sync.write(img);
};

const fakePage = (buffer) => ({
    waitForLoadState: async () => {},
    waitForFunction: async () => {},
    screenshot: async () => buffer,
});

const tmp = () => fs.mkdtempSync(path.join(os.tmpdir(), 'visual-'));

/** Corre fn con variables de entorno temporales. */
const withEnv = async (vars, fn) => {
    const previous = {};
    for (const [k, v] of Object.entries(vars)) {
        previous[k] = process.env[k];
        if (v === undefined) delete process.env[k];
        else process.env[k] = v;
    }
    try {
        return await fn();
    } finally {
        for (const [k, v] of Object.entries(previous)) {
            if (v === undefined) delete process.env[k];
            else process.env[k] = v;
        }
    }
};

test('compareImages: imágenes iguales coinciden con 0 píxeles distintos', () => {
    const r = compareImages(png(20, 20), png(20, 20), { maxDiffRatio: 0 });
    assert.equal(r.match, true);
    assert.equal(r.diffPixels, 0);
});

test('compareImages: imágenes distintas no coinciden y devuelven un diff', () => {
    const r = compareImages(png(20, 20), png(20, 20, { color: [0, 0, 0] }), { maxDiffRatio: 0.01 });
    assert.equal(r.match, false);
    assert.equal(r.diffPixels, 400);
    assert.ok(r.diffPng.length > 0);
});

test('compareImages: tamaño distinto falla con sizeMismatch', () => {
    const r = compareImages(png(20, 20), png(20, 21));
    assert.equal(r.match, false);
    assert.equal(r.sizeMismatch, true);
    assert.deepEqual(r.actual, { width: 20, height: 21 });
});

test('compareImages: el ratio decide si pasa (5% de diferencia)', () => {
    const base = png(20, 20);
    const cambiada = png(20, 20, { paint: 20 }); // 20 de 400 = 5%
    assert.equal(compareImages(base, cambiada, { maxDiffRatio: 0.06 }).match, true);
    assert.equal(compareImages(base, cambiada, { maxDiffRatio: 0.04 }).match, false);
    assert.equal(compareImages(base, cambiada, { maxDiffRatio: 0.05 }).ratio, 0.05);
});

test('assertValidName: rechaza path traversal y caracteres raros', () => {
    for (const malo of ['../x', 'a/b', 'a\\b', 'a b', '', 'a.png']) {
        assert.throws(() => assertValidName(malo), /inválido/, malo);
    }
    assert.doesNotThrow(() => assertValidName('home-Page_2'));
});

test('readMaxDiffRatio: default 0.01 y valores inválidos caen al default', () => {
    assert.equal(readMaxDiffRatio({}), 0.01);
    assert.equal(readMaxDiffRatio({ VISUAL_MAX_DIFF_RATIO: '0.05' }), 0.05);
    assert.equal(readMaxDiffRatio({ VISUAL_MAX_DIFF_RATIO: 'abc' }), 0.01);
    assert.equal(readMaxDiffRatio({ VISUAL_MAX_DIFF_RATIO: '2' }), 0.01);
});

test('compareScreenshot: sin baseline y sin UPDATE_BASELINES falla con mensaje claro', async () => {
    const dir = tmp();
    await withEnv({ UPDATE_BASELINES: undefined }, async () => {
        await assert.rejects(
            compareScreenshot(fakePage(png(10, 10)), 'home', { baselinesDir: dir }),
            /No hay baseline.*test:visual:update/
        );
    });
    assert.equal(fs.readdirSync(dir).length, 0);
});

test('compareScreenshot: con UPDATE_BASELINES crea y luego reescribe la baseline', async () => {
    const dir = tmp();
    await withEnv({ UPDATE_BASELINES: 'true' }, async () => {
        const a = await compareScreenshot(fakePage(png(10, 10)), 'home', { baselinesDir: dir });
        assert.equal(a.status, 'created');
        const archivo = path.join(dir, `home-${projectId()}.png`);
        assert.ok(fs.existsSync(archivo));
        const nueva = png(10, 10, { color: [0, 0, 0] });
        const b = await compareScreenshot(fakePage(nueva), 'home', { baselinesDir: dir });
        assert.equal(b.status, 'updated');
        assert.deepEqual(fs.readFileSync(archivo), nueva);
    });
});

test('compareScreenshot: pasa con baseline igual y falla escribiendo diff/actual si difiere', async () => {
    const dir = tmp();
    const out = tmp();
    await withEnv({ UPDATE_BASELINES: 'true' }, () =>
        compareScreenshot(fakePage(png(10, 10)), 'home', { baselinesDir: dir })
    );
    await withEnv({ UPDATE_BASELINES: undefined }, async () => {
        const ok = await compareScreenshot(fakePage(png(10, 10)), 'home', {
            baselinesDir: dir,
            outputDir: out,
        });
        assert.equal(ok.status, 'passed');
        await assert.rejects(
            compareScreenshot(fakePage(png(10, 10, { color: [0, 0, 0] })), 'home', {
                baselinesDir: dir,
                outputDir: out,
            }),
            /difiere de la baseline/
        );
        await assert.rejects(
            compareScreenshot(fakePage(png(11, 10)), 'home', { baselinesDir: dir, outputDir: out }),
            /difiere en tamaño/
        );
    });
    const carpeta = path.join(out, `home-${projectId()}`);
    assert.ok(fs.existsSync(path.join(carpeta, 'actual.png')));
});

test('compareScreenshot: nombre inválido falla antes de capturar', async () => {
    let capturo = false;
    const page = { ...fakePage(png(2, 2)), screenshot: async () => (capturo = true) };
    await assert.rejects(compareScreenshot(page, '../evil'), /inválido/);
    assert.equal(capturo, false);
});
