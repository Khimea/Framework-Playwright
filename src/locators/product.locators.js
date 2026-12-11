require('module-alias/register');
const { getPage } = require('@session');

const locators = {
    addProductToCart: () => getPage().getByRole('link', { name: 'Add to cart' }),
};

module.exports = { locators };
