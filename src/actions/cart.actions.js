require('module-alias/register');
const elements = require('@locators/cart.locators').locators;

class actions {
    async placeOrder() {
        await elements.placeOrderButton().click();
    }

    /** @param {string} data */
    async typeName(data) {
        await elements.inputName().fill(data);
    }

    /** @param {string} data */
    async typeCountry(data) {
        await elements.inputCountry().fill(data);
    }

    /** @param {string} data */
    async typeCity(data) {
        await elements.inputCity().fill(data);
    }

    /** @param {string} data */
    async typeCard(data) {
        await elements.inputCard().fill(data);
    }

    /** @param {string} data */
    async typeMonth(data) {
        await elements.inputMonth().fill(data);
    }

    /** @param {string} data */
    async typeYear(data) {
        await elements.inputYear().fill(data);
    }

    async purchase() {
        await elements.btnPurchase().click();
    }
}

module.exports = { actions };
