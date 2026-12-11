require('module-alias/register');
const { Given, When, Then } = require('@cucumber/cucumber');
const home = require('@tasks/home.task');

Given('Dirigirse a demoblaze website', async () => {
    await home.navigate();
});

When(/^Seleccionar producto (.*)$/, async function (product) {
    await home.clickProduct(product);
});

Then(/^Validar que el catálogo muestra (.*)$/, async function (product) {
    await home.validateProductListed(product);
});
