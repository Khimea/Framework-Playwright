require('module-alias/register');
const { When } = require('@cucumber/cucumber');
const navbar = require('@tasks/navbar.task');

When(/^Volver al (.*)$/, async function (name) {
    await navbar.clickNavItem(name);
});

When('Visualizar carrito', async function () {
    await navbar.clickNavItem('Cart');
});
