/** Escapa texto que viene de la página, del modelo o de los resultados antes de ponerlo en HTML. */
const escapeHtml = (/** @type {unknown} */ value) =>
    String(value ?? '')
        .replace(/&/g, '&amp;')
        .replace(/</g, '&lt;')
        .replace(/>/g, '&gt;')
        .replace(/"/g, '&quot;')
        .replace(/'/g, '&#39;');

module.exports = { escapeHtml };
