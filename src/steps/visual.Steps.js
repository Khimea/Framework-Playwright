require('module-alias/register');
const { Then } = require('@cucumber/cucumber');
const { getPage } = require('../../support/session');
const { compareScreenshot } = require('../../support/visual');

// Zonas que cambian solas en Demoblaze: el carrusel de portada rota cada pocos segundos.
const carousel = () => getPage().locator('#carouselExampleIndicators');

// El contenido (catálogo o detalle) se pinta por AJAX dentro de #tbodyid.
const contenido = () => getPage().locator('#tbodyid > *');

Then('La pantalla coincide con la referencia {string}', async function (name) {
    await compareScreenshot(getPage(), name, { mask: [carousel()], ready: [contenido()] });
});

Then('La página completa coincide con la referencia {string}', async function (name) {
    await compareScreenshot(getPage(), name, {
        mask: [carousel()],
        ready: [contenido()],
        fullPage: true,
    });
});
