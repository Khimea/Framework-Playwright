require('module-alias/register');
const { getPage } = require('@session');
const elements = require('@locators/demoblaze.locators').locators;

class actions {
    async navigate() {
        const url = process.env.WEB_URL;
        if (!url) throw new Error('WEB_URL environment variable is not defined');
        await getPage().goto(url);
    }

    async clickProduct(productName) {
        await elements.cardProduct().filter({ hasText: productName }).click();
    }

    async addToCart() {
        // El alert de confirmación aparece al hacer click: se registra la espera antes.
        const [dialog] = await Promise.all([
            getPage().waitForEvent('dialog'),
            elements.addProductToCart().click(),
        ]);
        await dialog.accept();
    }

    async clickNavItem(name) {
        await elements.homeNavBar().filter({ hasText: name }).click();
    }

    async openCart() {
        await elements.btnCart().click();
    }

    async placeOrder() {
        await elements.placeOrderButton().click();
    }

    async typeName(data) {
        await elements.inputName().fill(data);
    }

    async typeCountry(data) {
        await elements.inputCountry().fill(data);
    }

    async typeCity(data) {
        await elements.inputCity().fill(data);
    }

    async typeCard(data) {
        await elements.inputCard().fill(data);
    }

    async typeMonth(data) {
        await elements.inputMonth().fill(data);
    }

    async typeYear(data) {
        await elements.inputYear().fill(data);
    }

    async purchase() {
        await elements.btnPurchase().click();
    }
}

module.exports = { actions };
