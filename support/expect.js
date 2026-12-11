const { expect } = require('@playwright/test');

/**
 * `expect` de Playwright con un timeout propio. Fuera del runner de Playwright
 * (aquí corre Cucumber) el timeout por defecto es de 5 s y `expect.timeout` de
 * playwright.config.js no se aplica, así que se fija acá.
 * Se ajusta con la variable EXPECT_TIMEOUT (milisegundos).
 */
const timeout = Number(process.env.EXPECT_TIMEOUT) || 15000;

module.exports = { expect: expect.configure({ timeout }) };
