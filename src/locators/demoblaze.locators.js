require('module-alias/register');
const { getPage } = require('@session');

const locators = {
    cardProduct: () => getPage().locator('.card-title a'),
    addProductToCart: () => getPage().getByRole('link', { name: 'Add to cart' }),
    homeNavBar: () => getPage().locator('.nav-item'),
    btnCart: () => getPage().locator('#cartur'),
    placeOrderButton: () => getPage().getByRole('button', { name: 'Place Order' }),
    inputName: () => getPage().locator('#name'),
    inputCountry: () => getPage().locator('#country'),
    inputCity: () => getPage().locator('#city'),
    inputCard: () => getPage().locator('#card'),
    inputMonth: () => getPage().locator('#month'),
    inputYear: () => getPage().locator('#year'),
    btnPurchase: () => getPage().getByRole('button', { name: 'Purchase' }),
    lblPurchaseResult: () => getPage().locator('.sweet-alert h2'),
};

module.exports = { locators };
