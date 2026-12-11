require('module-alias/register');
const { getPage } = require('@session');

// La barra de navegación es común a todas las páginas. Se acota la búsqueda a
// `navigation` para que "Cart" no se confunda con el botón "Add to cart".
const locators = {
    /** @param {string} name */
    navLink: (name) => getPage().getByRole('navigation').getByRole('link', { name }),
};

module.exports = { locators };
