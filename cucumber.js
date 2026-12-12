// Configuración de Cucumber. Es .js (y no .json) porque los patrones de las
// etiquetas de Allure son expresiones regulares, que JSON no puede representar.
module.exports = {
    default: {
        failFast: false,
        require: [
            'support/*.js',
            'src/steps/*.js',
            'src/locators/*.js',
            'src/actions/*.js',
            'src/tasks/*.js',
        ],
        format: ['allure-cucumberjs/reporter'],
        formatOptions: {
            resultsDir: 'output/allure-results',
            // Tags de Gherkin que Allure convierte en agrupaciones del reporte:
            // @epic:Compras  @story:Flujo-completo  @severity:critical  @owner:qa
            labels: [
                { pattern: [/@epic:(.*)/], name: 'epic' },
                { pattern: [/@story:(.*)/], name: 'story' },
                { pattern: [/@severity:(.*)/], name: 'severity' },
                { pattern: [/@owner:(.*)/], name: 'owner' },
            ],
        },
    },
};
