require('module-alias/register');
const { Given, When, Then } = require('@cucumber/cucumber');
const demoblaze = require('@tasks/demoblaze.task');

Given('Dirigirse a demoblaze website', async () => {
    await demoblaze.navigate();
});

When(/^Seleccionar producto (.*)$/, async function (product) {
    await demoblaze.clickProduct(product);
});

When('Añadir producto al carro', async function () {
    await demoblaze.addToCart();
});

When(/^Volver al (.*)$/, async function (name) {
    await demoblaze.clickNavItem(name);
});

When('Visualizar carrito', async function () {
    await demoblaze.clickNavItem('Cart');
});

When('Crear orden de compra', async function () {
    await demoblaze.placeOrder();
});

When(/^Completar formulario compra con el json: (.*)$/, async function (json) {
    const data = require(`@data/${json}.json`);
    await demoblaze.fillPurchaseForm(data);
});

When('Comprar orden', async function () {
    await demoblaze.purchase();
});

Then('Compra exitosa', async function () {
    await demoblaze.validatePurchase();
});
