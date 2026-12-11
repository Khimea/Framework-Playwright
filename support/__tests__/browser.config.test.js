const { test, beforeEach } = require('node:test');
const assert = require('node:assert/strict');
const { resolveTarget } = require('../browser.Config');

const VARS = ['DEVICE', 'VIEWPORT', 'BROWSER_TYPE'];

beforeEach(() => {
    for (const name of VARS) delete process.env[name];
});

test('sin variables: escritorio en chromium con el viewport del proyecto', () => {
    const { browserType, contextOptions } = resolveTarget();
    assert.equal(browserType, 'chromium');
    assert.deepEqual(contextOptions.viewport, { width: 1920, height: 1080 });
    assert.notEqual(contextOptions.isMobile, true);
});

test('DEVICE con un proyecto de playwright.config emula mobile', () => {
    process.env.DEVICE = 'MobileChrome';
    const { browserType, contextOptions, label } = resolveTarget();
    assert.equal(browserType, 'chromium');
    assert.equal(contextOptions.isMobile, true);
    assert.equal(label, 'MobileChrome');
});

test('DEVICE con un dispositivo de Playwright usa el navegador del dispositivo', () => {
    process.env.DEVICE = 'iPhone 12';
    const { browserType, contextOptions } = resolveTarget();
    assert.equal(browserType, 'webkit');
    assert.equal(contextOptions.isMobile, true);
    assert.equal('defaultBrowserType' in contextOptions, false);
});

test('BROWSER_TYPE pisa el navegador del dispositivo', () => {
    process.env.DEVICE = 'iPhone 12';
    process.env.BROWSER_TYPE = 'chromium';
    assert.equal(resolveTarget().browserType, 'chromium');
});

test('firefox no recibe isMobile', () => {
    process.env.DEVICE = 'Pixel 5';
    process.env.BROWSER_TYPE = 'firefox';
    const { browserType, contextOptions } = resolveTarget();
    assert.equal(browserType, 'firefox');
    assert.equal('isMobile' in contextOptions, false);
});

test('VIEWPORT solo cambia el tamaño sin emular un dispositivo', () => {
    process.env.VIEWPORT = '390x844';
    const { browserType, contextOptions } = resolveTarget();
    assert.equal(browserType, 'chromium');
    assert.deepEqual(contextOptions.viewport, { width: 390, height: 844 });
    assert.notEqual(contextOptions.isMobile, true);
});

test('VIEWPORT pisa el tamaño de DEVICE', () => {
    process.env.DEVICE = 'Pixel 7';
    process.env.VIEWPORT = '600x900';
    const { contextOptions } = resolveTarget();
    assert.deepEqual(contextOptions.viewport, { width: 600, height: 900 });
    assert.equal(contextOptions.isMobile, true);
});

test('VIEWPORT inválido falla con un mensaje claro', () => {
    process.env.VIEWPORT = '390-844';
    assert.throws(() => resolveTarget(), /VIEWPORT=.*inválido/);
});

test('DEVICE inexistente falla y sugiere ejemplos', () => {
    process.env.DEVICE = 'NoExiste';
    assert.throws(() => resolveTarget(), /DEVICE="NoExiste" no existe/);
});

test('DEVICE=chromium equivale a no definirlo (escritorio)', () => {
    process.env.DEVICE = 'chromium';
    const { browserType, label } = resolveTarget();
    assert.equal(browserType, 'chromium');
    assert.equal(label, 'chromium');
});
