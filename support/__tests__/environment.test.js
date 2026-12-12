const { test } = require('node:test');
const assert = require('node:assert/strict');
const fs = require('fs');
const path = require('path');
const { resolveEnvironment, loadData, listEnvironments } = require('../environment');

const DATA = path.resolve(__dirname, '../../data');

test('sin ENV: usa WEB_URL y el directorio de datos global', () => {
    const r = resolveEnvironment({ WEB_URL: 'https://a.test/' });
    assert.deepEqual(r, { name: 'default', baseUrl: 'https://a.test/', dataDir: DATA });
});

test('sin ENV y sin WEB_URL: error con el mensaje de siempre', () => {
    assert.throws(() => resolveEnvironment({}), /WEB_URL environment variable is not defined/);
});

test('ENV sin WEB_URL: usa la baseUrl del ambiente', () => {
    const r = resolveEnvironment({ ENV: 'qa' });
    assert.equal(r.name, 'qa');
    assert.match(r.baseUrl, /^https:\/\//);
    assert.equal(r.dataDir, path.join(DATA, 'qa'));
});

test('WEB_URL explícita gana sobre la baseUrl del ambiente', () => {
    const r = resolveEnvironment({ ENV: 'qa', WEB_URL: 'https://override.test/' });
    assert.equal(r.baseUrl, 'https://override.test/');
});

test('ENV desconocido: error que lista los ambientes disponibles', () => {
    assert.throws(
        () => resolveEnvironment({ ENV: 'nope' }),
        (/** @type {Error} */ e) =>
            /nope/.test(e.message) && listEnvironments().every((n) => e.message.includes(n))
    );
});

test('ENV con path traversal o caracteres inválidos se rechaza', () => {
    for (const bad of ['../x', 'a/b', 'a\\b', 'qa.json', 'qa;rm']) {
        assert.throws(
            () => resolveEnvironment({ ENV: bad, WEB_URL: 'https://a.test/' }),
            /ENV inválido/,
            bad
        );
    }
});

test('loadData: sin ENV lee data/<name>.json', () => {
    const data = loadData('dataOrder', {});
    assert.deepEqual(data, JSON.parse(fs.readFileSync(path.join(DATA, 'dataOrder.json'), 'utf8')));
});

test('loadData: ENV sin carpeta propia cae al global', () => {
    assert.deepEqual(loadData('dataOrder', { ENV: 'qa' }), loadData('dataOrder', {}));
});

test('loadData: el dato por ambiente gana sobre el global', () => {
    const dir = path.join(DATA, 'zz_tmp_test');
    fs.mkdirSync(dir, { recursive: true });
    fs.writeFileSync(path.join(dir, 'dataOrder.json'), '{"name":"propio"}');
    try {
        assert.equal(loadData('dataOrder', { ENV: 'zz_tmp_test' }).name, 'propio');
    } finally {
        fs.rmSync(dir, { recursive: true, force: true });
    }
});

test('loadData: nombres inválidos o inexistentes fallan', () => {
    for (const bad of ['../dataOrder', 'a/b', 'a\\b', '']) {
        assert.throws(() => loadData(bad, {}), /Nombre de datos inválido/, bad);
    }
    assert.throws(() => loadData('noExiste', {}), /No existe el JSON/);
    assert.throws(() => loadData('dataOrder', { ENV: '../x' }), /ENV inválido/);
});
