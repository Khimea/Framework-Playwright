require('module-alias/register');
const { When, Then } = require('@cucumber/cucumber');
const cart = require('@tasks/cart.task');
const { loadData } = require('../../support/environment');

When('Crear orden de compra', async function () {
    await cart.placeOrder();
});

When(/^Completar formulario compra con el json: (.*)$/, async function (json) {
    const data = loadData(json);
    await cart.fillPurchaseForm(data);
});

When('Comprar orden', async function () {
    await cart.purchase();
});

Then('Compra exitosa', async function () {
    await cart.validatePurchase();
});
