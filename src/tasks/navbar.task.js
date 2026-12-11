require('module-alias/register');
const { actions } = require('@actions/navbar.actions');

class NavbarTask extends actions {}

module.exports = new NavbarTask();
