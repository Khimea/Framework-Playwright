require('module-alias/register');
const { getPage } = require('@session');

/**
 * Locators por rol y nombre accesible (lo que ve el usuario), no por clases CSS.
 * Cada uno es una función para resolver la página activa al usarlo.
 */

// Navegación y formulario viven dentro de un contenedor: se acota la búsqueda
// para que "Cart" no se confunda con "Add to cart".
const navigation = () => getPage().getByRole('navigation');
const orderDialog = () => getPage().getByRole('dialog', { name: 'Place order' });

const locators = {
    // Catálogo
    /** @param {string} name */
    product: (name) => getPage().getByRole('link', { name, exact: true }),
    addProductToCart: () => getPage().getByRole('link', { name: 'Add to cart' }),

    // Navegación ("Home", "Cart", ...)
    /** @param {string} name */
    navLink: (name) => navigation().getByRole('link', { name }),

    // Carrito
    placeOrderButton: () => getPage().getByRole('button', { name: 'Place Order' }),

    // Formulario de compra
    inputName: () => orderDialog().getByRole('textbox', { name: 'Name:' }),
    inputCountry: () => orderDialog().getByRole('textbox', { name: 'Country:' }),
    inputCity: () => orderDialog().getByRole('textbox', { name: 'City:' }),
    inputCard: () => orderDialog().getByRole('textbox', { name: 'Credit card:' }),
    inputMonth: () => orderDialog().getByRole('textbox', { name: 'Month:' }),
    inputYear: () => orderDialog().getByRole('textbox', { name: 'Year:' }),
    btnPurchase: () => orderDialog().getByRole('button', { name: 'Purchase' }),

    // Confirmación
    purchaseConfirmation: () =>
        getPage().getByRole('heading', { name: 'Thank you for your purchase!' }),
};

module.exports = { locators };
