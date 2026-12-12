require('module-alias/register');
const healing = require('@healing');
const { getPage } = require('@session');
const elements = require('@locators/home.locators').locators;

class actions {
    async navigate() {
        const url = process.env.WEB_URL;
        if (!url) throw new Error('WEB_URL environment variable is not defined');
        await getPage().goto(url);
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
