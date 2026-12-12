require('module-alias/register');
const healing = require('@healing');
const elements = require('@locators/navbar.locators').locators;

class actions {
    /** @param {string} name */
    async clickNavItem(name) {
        await healing.run(
            `navbar.navLink(${name})`,
            () => elements.navLink(name),
            (el) => el.click()
        );
    }
}

module.exports = { actions };
