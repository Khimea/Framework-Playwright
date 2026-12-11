const locators = {
    cardProduct: () => global.page.locator('.card-title'),
    addProductToCart: () => global.page.getByRole('link', { name: 'Add to cart' }),
    homeNavBar: () => global.page.locator('.nav-item'),
    btnCart: () => global.page.locator('#cartur'),
    placeOrderButton: () => global.page.getByRole('button', { name: 'Place Order' }),
    inputName: () => global.page.locator('#name'),
    inputCountry: () => global.page.locator('#country'),
    inputCity: () => global.page.locator('#city'),
    inputCard: () => global.page.locator('#card'),
    inputMonth: () => global.page.locator('#month'),
    inputYear: () => global.page.locator('#year'),
    btnPurchase: () => global.page.getByRole('button', { name: 'Purchase' }),
    lblPurchaseResult: () => global.page.locator('.sweet-alert h2'),
};

module.exports = { locators };
