require('module-alias/register');
const { getPage } = require('@session');

const locators = {
    /** @param {string} name */
    product: (name) => getPage().getByRole('link', { name, exact: true }),
};

module.exports = { locators };
