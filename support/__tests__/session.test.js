const { test, beforeEach } = require('node:test');
const assert = require('node:assert/strict');
const session = require('../session');

beforeEach(() => session.clear());

test('getPage, getContext y getBrowser fallan con un mensaje claro sin sesión', () => {
    assert.throws(() => session.getPage(), /No hay page activo/);
    assert.throws(() => session.getContext(), /No hay context activo/);
    assert.throws(() => session.getBrowser(), /No hay browser activo/);
});

test('peek* devuelve null sin lanzar error', () => {
    assert.equal(session.peekPage(), null);
    assert.equal(session.peekContext(), null);
    assert.equal(session.peekBrowser(), null);
});

test('set* y get* devuelven el mismo objeto', () => {
    const page = /** @type {any} */ ({ name: 'page' });
    const context = /** @type {any} */ ({ name: 'context' });
    const browser = /** @type {any} */ ({ name: 'browser' });
    session.setPage(page);
    session.setContext(context);
    session.setBrowser(browser);
    assert.equal(session.getPage(), page);
    assert.equal(session.getContext(), context);
    assert.equal(session.getBrowser(), browser);
});

test('setPage reemplaza la página activa (popup)', () => {
    const first = /** @type {any} */ ({ id: 1 });
    const popup = /** @type {any} */ ({ id: 2 });
    session.setPage(first);
    session.setPage(popup);
    assert.equal(session.getPage(), popup);
});

test('clear deja la sesión vacía', () => {
    session.setPage(/** @type {any} */ ({}));
    session.clear();
    assert.equal(session.peekPage(), null);
    assert.throws(() => session.getPage(), /No hay page activo/);
});
