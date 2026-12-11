require('module-alias/register');
const { getPage } = require('@session');

// El formulario de compra es un diálogo modal: se acota para buscar dentro de él.
const orderDialog = () => getPage().getByRole('dialog', { name: 'Place order' });

const locators = {
    placeOrderButton: () => getPage().getByRole('button', { name: 'Place Order' }),

    inputName: () => orderDialog().getByRole('textbox', { name: 'Name:' }),
    inputCountry: () => orderDialog().getByRole('textbox', { name: 'Country:' }),
    inputCity: () => orderDialog().getByRole('textbox', { name: 'City:' }),
    inputCard: () => orderDialog().getByRole('textbox', { name: 'Credit card:' }),
    inputMonth: () => orderDialog().getByRole('textbox', { name: 'Month:' }),
    inputYear: () => orderDialog().getByRole('textbox', { name: 'Year:' }),
    btnPurchase: () => orderDialog().getByRole('button', { name: 'Purchase' }),

    purchaseConfirmation: () =>
        getPage().getByRole('heading', { name: 'Thank you for your purchase!' }),
};

module.exports = { locators };
