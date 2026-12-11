require('module-alias/register');
const { expect } = require('@playwright/test');
const { actions } = require('@actions/product.actions');

class ProductTask extends actions {
    /** @param {string} message */
    validateAddedMessage(message) {
        expect(message).toBe('Product added');
    }
}

module.exports = new ProductTask();
