require('module-alias/register');
const { When, Then } = require('@cucumber/cucumber');
const assert = require('node:assert/strict');

/**
 * Credenciales del .env, leídas en runtime. Si faltan (por ejemplo en CI, donde no hay .env)
 * devuelve null y el escenario se SALTA con un aviso, en vez de fallar por algo que no es un
 * bug. Nunca muestra valores.
 */
const credenciales = () => {
    const username = process.env.WEB_USERNAME;
    const password = process.env.WEB_PASSWORD;
    if (!username || !password) {
        console.warn(
            '[api] Escenario omitido: faltan WEB_USERNAME y/o WEB_PASSWORD (necesarias para el login por API).'
        );
        return null;
    }
    return { username, password };
};

/** Ejecuta una llamada y deja la respuesta en el world para los Then. */
const llamar = async (/** @type {any} */ world, /** @type {() => Promise<any>} */ accion) => {
    world.respuesta = await accion();
};

When('Consulto el listado de productos por API', async function () {
    await llamar(this, () => this.api.listarProductos());
});

When('Consulto por API el producto con id {int}', async function (id) {
    await llamar(this, () => this.api.verProducto(id));
});

When('Inicio sesión por API con las credenciales del entorno', async function () {
    const credencial = credenciales();
    if (!credencial) return 'skipped';
    const { username, password } = credencial;
    this.api.registrarSecretos(password);
    await llamar(this, () => this.api.login(username, password));
});

When('Inicio sesión por API con una contraseña incorrecta', async function () {
    const credencial = credenciales();
    if (!credencial) return 'skipped';
    const { username, password } = credencial;
    const incorrecta = `${password}-incorrecta-${Date.now()}`;
    this.api.registrarSecretos(password, incorrecta);
    await llamar(this, () => this.api.login(username, incorrecta));
});

When('Inicio sesión por API con un usuario inexistente', async function () {
    const usuario = `no_existe_${Date.now()}`;
    await llamar(this, () => this.api.login(usuario, 'clave-de-prueba'));
});

Then('La API responde con productos que tienen id, título y precio', function () {
    const { status, json } = this.respuesta;
    assert.equal(status, 200, `GET /entries devolvió status ${status}`);
    const items = json?.Items;
    assert.ok(Array.isArray(items) && items.length > 0, 'El listado no trajo productos');
    for (const item of items) {
        assert.ok(
            Number.isInteger(item.id),
            `Producto sin id numérico: ${JSON.stringify(item.id)}`
        );
        assert.ok(item.title, `El producto ${item.id} no tiene título`);
        assert.ok(
            typeof item.price === 'number' && item.price > 0,
            `El producto ${item.id} no tiene precio`
        );
    }
});

Then('La ficha devuelta tiene el título {string}', function (titulo) {
    const { status, json } = this.respuesta;
    assert.equal(status, 200, `POST /view devolvió status ${status}`);
    assert.equal(json?.title, titulo);
});

Then('La API devuelve un token de sesión', function () {
    const { status, texto, json } = this.respuesta;
    assert.equal(status, 200, `POST /login devolvió status ${status}`);
    // Éxito: texto "Auth_token: <valor>". Error: {errorMessage}. El valor nunca se imprime.
    assert.ok(
        !json?.errorMessage,
        `El login por API fue rechazado: "${json?.errorMessage}". Revisá WEB_USERNAME/WEB_PASSWORD del .env.`
    );
    assert.match(String(texto), /Auth_token:\s*\S+/, 'La respuesta no contiene un token de sesión');
});

Then('La API responde el error {string}', function (mensaje) {
    const { json } = this.respuesta;
    assert.equal(json?.errorMessage, mensaje);
});
