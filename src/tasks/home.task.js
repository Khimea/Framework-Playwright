require('module-alias/register');
const { expect } = require('@playwright/test');
const { actions } = require('@actions/home.actions');
const elements = require('@locators/home.locators').locators;

class HomeTask extends actions {
    /** @param {string} productName */
    async validateProductListed(productName) {
        await expect(elements.product(productName)).toBeVisible();
    }
}

module.exports = new HomeTask();
