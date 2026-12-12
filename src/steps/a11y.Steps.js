require('module-alias/register');
const { Then } = require('@cucumber/cucumber');
const { getPage } = require('../../support/session');
const { checkAccessibility, IMPACTS } = require('../../support/a11y');

Then('La página no tiene violaciones de accesibilidad', async function () {
    await checkAccessibility(getPage());
});

Then(
    'La página no tiene violaciones de accesibilidad de impacto {string}',
    async function (impact) {
        const nivel = String(impact).trim().toLowerCase();
        if (!IMPACTS.includes(nivel)) {
            throw new Error(`Impacto "${impact}" inválido. Usar: ${IMPACTS.join(', ')}`);
        }
        await checkAccessibility(getPage(), { failImpact: nivel, forceStrict: true });
    }
);
