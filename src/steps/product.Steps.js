require('module-alias/register');
const { When, Then } = require('@cucumber/cucumber');
const product = require('@tasks/product.task');

When('Añadir producto al carro', async function () {
    // El mensaje queda en el World para poder validarlo en un Then posterior.
    this.alertMessage = await product.addToCart();
});

Then('Validar confirmación de producto agregado', async function () {
    product.validateAddedMessage(this.alertMessage);
});
