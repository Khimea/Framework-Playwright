require('module-alias/register');
const healing = require('@healing');
const { getPage } = require('@session');
const { resolveEnvironment } = require('../../support/environment');
const elements = require('@locators/home.locators').locators;

class actions {
    async navigate() {
        await getPage().goto(resolveEnvironment().baseUrl);
    }

    /** @param {string} productName */
    async clickProduct(productName) {
        await healing.run(
            `home.product(${productName})`,
            () => elements.product(productName),
            (el) => el.click()
        );
    }
}

module.exports = { actions };
