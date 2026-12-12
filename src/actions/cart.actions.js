require('module-alias/register');
const healing = require('@healing');
const elements = require('@locators/cart.locators').locators;

class actions {
    async placeOrder() {
        await healing.run('cart.placeOrderButton', elements.placeOrderButton, (el) => el.click());
    }

    /** @param {string} data */
    async typeName(data) {
        await healing.run('cart.inputName', elements.inputName, (el) => el.fill(data));
    }

    /** @param {string} data */
    async typeCountry(data) {
        await healing.run('cart.inputCountry', elements.inputCountry, (el) => el.fill(data));
    }

    /** @param {string} data */
    async typeCity(data) {
        await healing.run('cart.inputCity', elements.inputCity, (el) => el.fill(data));
    }

    /** @param {string} data */
    async typeCard(data) {
        await healing.run('cart.inputCard', elements.inputCard, (el) => el.fill(data));
    }

    /** @param {string} data */
    async typeMonth(data) {
        await healing.run('cart.inputMonth', elements.inputMonth, (el) => el.fill(data));
    }

    /** @param {string} data */
    async typeYear(data) {
        await healing.run('cart.inputYear', elements.inputYear, (el) => el.fill(data));
    }

    async purchase() {
        await healing.run('cart.btnPurchase', elements.btnPurchase, (el) => el.click());
    }
}

module.exports = { actions };
