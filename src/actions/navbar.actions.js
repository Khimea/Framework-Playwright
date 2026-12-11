require('module-alias/register');
const elements = require('@locators/navbar.locators').locators;

class actions {
    /** @param {string} name */
    async clickNavItem(name) {
        await elements.navLink(name).click();
    }
}

module.exports = { actions };
