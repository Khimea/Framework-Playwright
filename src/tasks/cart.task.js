require('module-alias/register');
const { expect } = require('@playwright/test');
const { getPage } = require('@session');
const { actions } = require('@actions/cart.actions');
const elements = require('@locators/cart.locators').locators;

class CartTask extends actions {
    /** @param {{ name: string, country: string, city: string, card: string, month: string, year: string }} data */
    async fillPurchaseForm(data) {
        await getPage().waitForURL('**/cart.html');
        await this.typeName(data.name);
        await this.typeCountry(data.country);
        await this.typeCity(data.city);
        await this.typeCard(data.card);
        await this.typeMonth(data.month);
        await this.typeYear(data.year);
    }

    async validatePurchase() {
        await expect(elements.purchaseConfirmation()).toBeVisible();
    }
}

module.exports = new CartTask();
