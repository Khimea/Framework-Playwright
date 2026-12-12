require('module-alias/register');
const healing = require('@healing');
const { getPage } = require('@session');
const elements = require('@locators/product.locators').locators;

class actions {
    /**
     * Agrega el producto al carro y acepta el alert de confirmación.
     * La espera del alert se registra antes del click para no perderlo.
     * @returns {Promise<string>} el mensaje del alert
     */
    async addToCart() {
        const [dialog] = await Promise.all([
            getPage().waitForEvent('dialog'),
            healing.run('product.addProductToCart', elements.addProductToCart, (el) => el.click()),
        ]);
        const message = dialog.message();
        await dialog.accept();
        return message;
    }
}

module.exports = { actions };
