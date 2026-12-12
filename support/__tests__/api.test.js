const { test } = require('node:test');
const assert = require('node:assert/strict');
const http = require('node:http');
const {
    resolverBaseUrl,
    codificarPassword,
    construirLogin,
    recortar,
    enmascarar,
    resumirIntercambio,
    crearCliente,
} = require('../api/client');

test('resolverBaseUrl usa API_URL sin barra final o el default de Demoblaze', () => {
    assert.equal(resolverBaseUrl({}), 'https://api.demoblaze.com');
    assert.equal(
        resolverBaseUrl({ API_URL: ' http://localhost:3000/// ' }),
        'http://localhost:3000'
    );
});

test('construirLogin envía la contraseña en base64', () => {
    assert.equal(codificarPassword('abc'), 'YWJj');
    assert.deepEqual(construirLogin('ana', 'abc'), { username: 'ana', password: 'YWJj' });
});

test('recortar corta el texto e indica lo omitido', () => {
    assert.equal(recortar('hola', 10), 'hola');
    assert.match(recortar('x'.repeat(30), 10), /^x{10}… \[\+20 caracteres\]$/);
});

test('enmascarar oculta claves sensibles, patrones de token y secretos conocidos', () => {
    const salida = enmascarar(
        {
            username: 'ana',
            password: 'YWJj',
            anidado: { Auth_token: 'zzz', nota: 'clave abc y YWJj' },
        },
        ['abc', 'YWJj']
    );
    assert.deepEqual(salida, {
        username: 'ana',
        password: '***',
        anidado: { Auth_token: '***', nota: 'clave *** y ***' },
    });
    assert.equal(enmascarar('Auth_token: abc123XYZ'), 'Auth_token: ***');
});

test('resumirIntercambio no deja secretos y recorta cuerpos largos', () => {
    const resumen = resumirIntercambio(
        {
            metodo: 'POST',
            ruta: '/login',
            status: 200,
            duracionMs: 12,
            peticion: construirLogin('ana', 'secreta'),
            respuesta: `Auth_token: TOKEN-SECRETO ${'z'.repeat(2000)}`,
        },
        ['secreta']
    );
    const texto = JSON.stringify(resumen);
    assert.ok(!texto.includes('c2VjcmV0YQ'), 'no debe aparecer la contraseña en base64');
    assert.ok(!texto.includes('TOKEN-SECRETO'));
    assert.ok(texto.length < 1500);
    assert.equal(resumen.status, 200);
});

test('el cliente arma las requests correctas contra un servidor local', async () => {
    /** @type {{ method?: string, url?: string, body: string }[]} */
    const vistas = [];
    const servidor = http.createServer((req, res) => {
        let body = '';
        req.on('data', (c) => (body += c));
        req.on('end', () => {
            vistas.push({ method: req.method, url: req.url, body });
            res.setHeader('content-type', 'application/json');
            res.end(req.url === '/login' ? 'Auth_token: SECRETO-DEL-SERVIDOR' : '{"Items":[]}');
        });
    });
    await new Promise((r) => servidor.listen(0, '127.0.0.1', () => r(undefined)));
    const puerto = /** @type {import('node:net').AddressInfo} */ (servidor.address()).port;
    /** @type {any[]} */
    const adjuntos = [];
    const cliente = await crearCliente({
        baseURL: `http://127.0.0.1:${puerto}`,
        adjuntar: (r) => {
            adjuntos.push(r);
            throw new Error('un fallo al adjuntar no debe romper la llamada');
        },
    });
    try {
        cliente.registrarSecretos('mi-clave');
        const login = await cliente.login('ana', 'mi-clave');
        await cliente.listarProductos();
        await cliente.verProducto(7);

        assert.equal(login.status, 200);
        assert.equal(vistas[0].method, 'POST');
        assert.deepEqual(JSON.parse(vistas[0].body), construirLogin('ana', 'mi-clave'));
        assert.equal(vistas[1].method, 'GET');
        assert.equal(vistas[1].url, '/entries');
        assert.deepEqual(JSON.parse(vistas[2].body), { id: '7' });

        const reporte = JSON.stringify(adjuntos);
        assert.equal(adjuntos.length, 3);
        assert.ok(!reporte.includes('SECRETO-DEL-SERVIDOR'));
        assert.ok(!reporte.includes(codificarPassword('mi-clave')));
    } finally {
        await cliente.dispose();
        await new Promise((r) => servidor.close(() => r(undefined)));
    }
});
