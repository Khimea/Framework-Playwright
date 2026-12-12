// @ts-nocheck -- usa páginas y locators falsos (test doubles) que no cumplen los tipos completos de Playwright
const { test, beforeEach, afterEach } = require('node:test');
const assert = require('node:assert/strict');
const fs = require('fs');
const os = require('os');
const path = require('path');
const session = require('../session');
const healing = require('../healing');
const { readConfig } = require('../healing/config');
const { parseProposal, buildLocator, toSource } = require('../healing/proposal');
const { askModel } = require('../healing/provider');
const { rewrite, applyToSource } = require('../healing/apply');

const realFetch = global.fetch;
/** @type {NodeJS.ProcessEnv} */
let savedEnv;
let outDir;

beforeEach(() => {
    savedEnv = { ...process.env };
    outDir = fs.mkdtempSync(path.join(os.tmpdir(), 'healing-'));
    process.env.HEALING = 'true';
    process.env.HEALING_OUTPUT_DIR = outDir;
    process.env.ANTHROPIC_API_KEY = 'test-key';
    process.env.HEALING_WAIT_MS = '50';
    delete process.env.HEALING_APPLY;
    delete process.env.CI;
    healing.reset();
    session.clear();
});

afterEach(() => {
    process.env = savedEnv;
    global.fetch = realFetch;
    fs.rmSync(outDir, { recursive: true, force: true });
});

/** Página y locators falsos: alcanza para probar el flujo sin navegador. */
const fakeEnv = ({ candidateCount = 1 } = {}) => {
    const candidate = {
        toString: () => "getByRole('button', { name: 'Buy' })",
        count: async () => candidateCount,
        waitFor: async () => {},
    };
    const page = {
        url: () => 'https://shop.test/cart',
        isClosed: () => false,
        locator: () => ({ ariaSnapshot: async () => '- button "Buy"\n- textbox "Name": secret' }),
        getByRole: () => candidate,
    };
    const broken = {
        toString: () => "getByRole('button', { name: 'Purchase' })",
        waitFor: async () => {
            throw new Error('Timeout 50ms exceeded');
        },
        click: async () => {
            throw new Error('Timeout 50ms exceeded');
        },
    };
    session.setPage(/** @type {any} */ (page));
    return { page, broken, candidate };
};

const modelReplies = (json) => {
    const calls = [];
    global.fetch = async (url, init) => {
        calls.push({ url, init });
        return {
            ok: true,
            json: async () => ({ content: [{ type: 'text', text: JSON.stringify(json) }] }),
        };
    };
    return calls;
};

test('config: apagado por defecto y lee proveedor, clave y modelo', () => {
    assert.equal(readConfig({}).enabled, false);
    const cfg = readConfig({ HEALING: 'true', ANTHROPIC_API_KEY: 'k' });
    assert.equal(cfg.provider, 'anthropic');
    assert.equal(cfg.apiKey, 'k');
    assert.equal(cfg.model, 'claude-haiku-5-5');
    const oa = readConfig({ HEALING_PROVIDER: 'openai', OPENAI_API_KEY: 'o', HEALING_MODEL: 'm' });
    assert.equal(oa.apiKey, 'o');
    assert.equal(oa.baseUrl, 'https://api.openai.com/v1');
});

test('proposal: acepta la gramática cerrada y rechaza lo demás', () => {
    const ok = parseProposal('```json\n{"strategy":"role","role":"button","value":"Buy"}\n```');
    assert.equal(ok.strategy, 'role');
    assert.equal(parseProposal('{"strategy":"none"}'), null);
    assert.throws(() => parseProposal('{"strategy":"css","value":"#x"}'), /no permitida/);
    assert.throws(() => parseProposal('{"strategy":"role","role":"b; drop"}'), /Rol inválido/);
    assert.throws(() => parseProposal('sin json'), /no contiene JSON/);
});

test('proposal: toSource genera el código para el archivo de locators', () => {
    const p = parseProposal(
        '{"strategy":"role","role":"button","value":"Buy","exact":true,"within":{"role":"dialog","name":"Order"}}'
    );
    assert.equal(
        toSource(p),
        `getPage().getByRole("dialog", { name: "Order" }).getByRole("button", { name: "Buy", exact: true })`
    );
});

test('provider: Anthropic manda x-api-key y devuelve el texto', async () => {
    const calls = modelReplies({ strategy: 'none' });
    const text = await askModel({ system: 's', user: 'u' }, readConfig(process.env));
    assert.match(text, /none/);
    assert.equal(calls[0].url, 'https://api.anthropic.com/v1/messages');
    assert.equal(calls[0].init.headers['x-api-key'], 'test-key');
});

test('provider: sin clave falla nombrando la variable, sin filtrar nada más', async () => {
    delete process.env.ANTHROPIC_API_KEY;
    await assert.rejects(
        askModel({ system: 's', user: 'u' }, readConfig(process.env)),
        /ANTHROPIC_API_KEY/
    );
});

test('run: con HEALING apagado ejecuta la operación sin tocar nada', async () => {
    process.env.HEALING = 'false';
    const calls = modelReplies({});
    const result = await healing.run(
        'cart.x',
        () => 'loc',
        async (l) => `ok:${l}`
    );
    assert.equal(result, 'ok:loc');
    assert.equal(calls.length, 0);
});

test('run: cura un locator roto, reintenta y registra el heal', async () => {
    const { broken, candidate } = fakeEnv();
    const calls = modelReplies({
        strategy: 'role',
        role: 'button',
        value: 'Buy',
        reason: 'mismo botón',
    });
    let used;
    await healing.run(
        'cart.btnPurchase',
        () => broken,
        async (l) => (used = l)
    );
    assert.equal(used, candidate);
    const events = healing.takeEvents();
    assert.equal(events.length, 1);
    assert.equal(events[0].source, 'model');
    assert.match(events[0].original, /Purchase/);
    // El valor del textbox no debe viajar al modelo.
    const sent = JSON.parse(calls[0].init.body).messages[0].content;
    assert.ok(!sent.includes('secret'));
    assert.ok(fs.existsSync(path.join(outDir, `report-${process.pid}.json`)));
});

test('run: segunda vez usa la caché y no consulta al modelo', async () => {
    const { broken } = fakeEnv();
    const calls = modelReplies({ strategy: 'role', role: 'button', value: 'Buy' });
    await healing.run(
        'cart.btnPurchase',
        () => broken,
        async () => {}
    );
    await healing.run(
        'cart.btnPurchase',
        () => broken,
        async () => {}
    );
    assert.equal(calls.length, 1);
    assert.equal(healing.takeEvents()[1].source, 'cache');
});

test('run: si el candidato no es único, falla con el error original', async () => {
    const { broken } = fakeEnv({ candidateCount: 2 });
    modelReplies({ strategy: 'role', role: 'button', value: 'Buy' });
    await assert.rejects(
        healing.run(
            'cart.btnPurchase',
            () => broken,
            (l) => l.click()
        ),
        /Timeout 50ms/
    );
    assert.equal(healing.takeEvents().length, 0);
});

test('run: respeta HEALING_MAX_CALLS', async () => {
    process.env.HEALING_MAX_CALLS = '0';
    const { broken } = fakeEnv();
    const calls = modelReplies({ strategy: 'role', role: 'button', value: 'Buy' });
    await assert.rejects(
        healing.run(
            'cart.btnPurchase',
            () => broken,
            (l) => l.click()
        ),
        /Timeout 50ms/
    );
    assert.equal(calls.length, 0);
});

test('apply: reescribe solo el locator indicado y respeta los que tienen parámetros', () => {
    const src = [
        'const locators = {',
        "    a: () => getPage().getByRole('button', { name: 'A, B' }),",
        '    b: () =>',
        "        getPage().getByRole('link', { name: 'B' }),",
        "    c: (name) => getPage().getByRole('link', { name }),",
        '};',
    ].join('\n');
    const out = rewrite(src, 'b', "getPage().getByRole('link', { name: 'B2' })");
    assert.match(out, /name: 'B2'/);
    assert.match(out, /name: 'A, B'/);
    assert.equal(rewrite(src, 'c', 'x'), null);
    assert.throws(() => rewrite(src, 'a', 'getPage().('), SyntaxError);
});

test('apply: escribe el archivo de locators y no toca nada si la página no existe', async () => {
    const root = fs.mkdtempSync(path.join(os.tmpdir(), 'apply-'));
    fs.mkdirSync(path.join(root, 'src', 'locators'), { recursive: true });
    const file = path.join(root, 'src', 'locators', 'cart.locators.js');
    fs.writeFileSync(
        file,
        "const l = {\n    buy: () => getPage().getByRole('button', { name: 'Old' }),\n};\n"
    );
    const done = await applyToSource(
        'cart.buy',
        "getPage().getByRole('button', { name: 'New' })",
        root
    );
    assert.equal(done.applied, true);
    assert.match(fs.readFileSync(file, 'utf8'), /name: 'New'|name: "New"/);
    const missing = await applyToSource('nope.buy', 'x', root);
    assert.equal(missing.applied, false);
    fs.rmSync(root, { recursive: true, force: true });
});

test('run: HEALING_APPLY se ignora en CI', async () => {
    process.env.HEALING_APPLY = 'true';
    process.env.CI = 'true';
    const { broken } = fakeEnv();
    modelReplies({ strategy: 'role', role: 'button', value: 'Buy' });
    await healing.run(
        'cart.btnPurchase',
        () => broken,
        async () => {}
    );
    assert.equal(healing.takeEvents()[0].applied, false);
});

test('buildLocator usa los getBy* de Playwright con el contenedor', () => {
    /** @type {any[]} */
    const seen = [];
    /** @type {any} */
    const root = { getByRole: (/** @type {any[]} */ ...a) => (seen.push(a), root) };
    buildLocator(
        root,
        parseProposal(
            '{"strategy":"role","role":"button","value":"Buy","within":{"role":"dialog","name":"O"}}'
        )
    );
    assert.deepEqual(seen[0], ['dialog', { name: 'O' }]);
    assert.deepEqual(seen[1], ['button', { name: 'Buy', exact: false }]);
});

test('toSource conserva el valor citado aunque contenga llaves vacías', () => {
    const p = parseProposal('{"strategy":"text","value":"{  }"}');
    assert.equal(toSource(p), 'getPage().getByText("{  }")');
});

test('provider: la clave no aparece en el mensaje de error', async () => {
    global.fetch = async () => ({ ok: false, status: 401, text: async () => 'bad key test-key!' });
    await assert.rejects(askModel({ system: 's', user: 'u' }, readConfig(process.env)), (error) => {
        assert.match(error.message, /\[redacted\]/);
        assert.ok(!error.message.includes('test-key'));
        return true;
    });
});

test('summary: neutraliza tablas, saltos de línea y HTML en los datos', () => {
    const { toMarkdown } = require('../healing/summary');
    const md = toMarkdown([
        {
            name: 'x',
            original: 'o',
            healed: 'h',
            source: 'model',
            reason: 'ok |\n| FAKE | PASS |<img src=x>',
        },
    ]);
    const rows = md.split('\n').filter((l) => l.startsWith('| ') && !l.includes('---'));
    assert.equal(rows.length, 2); // encabezado + una sola fila de datos
    assert.ok(!/(^|[^\\])</.test(md), 'todo < debe ir escapado');
});

test('apply: una coma dentro de un comentario no corta la expresión', () => {
    const src =
        'const l = {\n    a: () => getPage().x() /* nota, con coma */,\n    b: () => 1,\n};\n';
    const out = rewrite(src, 'a', 'getPage().y()');
    assert.match(out, /a: \(\) => getPage\(\)\.y\(\),/);
});

test('apply: rechaza nombres que intenten salir de src/locators', async () => {
    const res = await applyToSource('../../etc.passwd', 'x', os.tmpdir());
    assert.equal(res.applied, false);
    assert.match(res.reason, /nombre inválido/);
});

test('apply: dos parches simultáneos al mismo archivo no se pisan', async () => {
    const root = fs.mkdtempSync(path.join(os.tmpdir(), 'apply-lock-'));
    fs.mkdirSync(path.join(root, 'src', 'locators'), { recursive: true });
    const file = path.join(root, 'src', 'locators', 'cart.locators.js');
    fs.writeFileSync(file, 'const l = {\n    a: () => 1,\n    b: () => 2,\n};\n');
    const [x, y] = await Promise.all([
        applyToSource('cart.a', '10', root),
        applyToSource('cart.b', '20', root),
    ]);
    assert.ok(x.applied && y.applied);
    const out = fs.readFileSync(file, 'utf8');
    assert.match(out, /a: \(\) => 10/);
    assert.match(out, /b: \(\) => 20/);
    assert.ok(!fs.existsSync(`${file}.lock`));
    fs.rmSync(root, { recursive: true, force: true });
});

test('run: descarta una propuesta de otro rol que el locator original', async () => {
    const { broken } = fakeEnv();
    // el original es un button; el modelo propone un link
    modelReplies({ strategy: 'role', role: 'link', value: 'Buy' });
    await assert.rejects(
        healing.run(
            'cart.btnPurchase',
            () => broken,
            (l) => l.click()
        ),
        /Timeout 50ms/
    );
    assert.equal(healing.takeEvents().length, 0);
});

test('run: no cachea un heal si la acción falla después', async () => {
    const { broken } = fakeEnv();
    modelReplies({ strategy: 'role', role: 'button', value: 'Buy' });
    await assert.rejects(
        healing.run(
            'cart.btnPurchase',
            () => broken,
            async () => {
                throw new Error('la acción falló');
            }
        ),
        /la acción falló/
    );
    assert.equal(fs.existsSync(path.join(outDir, 'cache.json')), false);
});

test('maskSnapshot: tapa correos y números largos además de los campos de texto', () => {
    const out = healing.maskSnapshot(
        '- text: ana@example.com\n- text: 4111 1111 1111 1111\n- link "Home"'
    );
    assert.ok(!out.includes('ana@example.com'));
    assert.ok(!out.includes('4111'));
    assert.ok(out.includes('link "Home"'));
});
