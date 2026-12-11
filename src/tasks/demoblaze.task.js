require('module-alias/register');
const { getPage } = require('@session');
const { expect } = require('@playwright/test');
const { actions } = require('@actions/demoblaze.actions');
const elements = require('@locators/demoblaze.locators').locators;

class DemoblazeTask extends actions {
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
        await expect(elements.lblPurchaseResult()).toHaveText('Thank you for your purchase!');
    }
}

module.exports = new DemoblazeTask();
