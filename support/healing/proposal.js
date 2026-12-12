/**
 * Propuesta de locator devuelta por el modelo. Nunca se ejecuta código del
 * modelo: se parsea un JSON, se valida contra una gramática cerrada y recién
 * ahí se arma el locator con la API de Playwright.
 */

const STRATEGIES = ['role', 'label', 'text', 'placeholder', 'testid'];
const MAX_TEXT = 200;

/** @typedef {{ role: string, name?: string }} Scope */
/** @typedef {{ strategy: string, role?: string, value?: string, exact?: boolean, within?: Scope | null, reason?: string }} Proposal */

/** @param {unknown} v */
const isText = (v) => typeof v === 'string' && v.trim().length > 0 && v.length <= MAX_TEXT;
/** @param {unknown} v */
const isRole = (v) => typeof v === 'string' && /^[a-z]{2,30}$/.test(v);

/**
 * Extrae el primer objeto JSON de la respuesta (el modelo a veces lo envuelve en un bloque de código).
 * @param {string} text
 * @returns {Proposal | null} null si el modelo no encontró candidato
 */
const parseProposal = (text) => {
    const start = text.indexOf('{');
    const end = text.lastIndexOf('}');
    if (start === -1 || end <= start) throw new Error('La respuesta del modelo no contiene JSON');
    /** @type {any} */
    const raw = JSON.parse(text.slice(start, end + 1));

    if (raw.strategy === 'none') return null;
    if (!STRATEGIES.includes(raw.strategy)) {
        throw new Error(`Estrategia no permitida: ${String(raw.strategy).slice(0, 40)}`);
    }
    if (raw.strategy === 'role') {
        if (!isRole(raw.role)) throw new Error('Rol inválido en la propuesta');
        if (raw.value != null && !isText(raw.value)) throw new Error('Nombre inválido');
    } else if (!isText(raw.value)) {
        throw new Error('La propuesta no trae un texto válido');
    }
    let within = null;
    if (raw.within) {
        if (!isRole(raw.within.role) || (raw.within.name != null && !isText(raw.within.name))) {
            throw new Error('Contenedor inválido en la propuesta');
        }
        within = { role: raw.within.role, name: raw.within.name ?? undefined };
    }
    return {
        strategy: raw.strategy,
        role: raw.role,
        value: raw.value ?? undefined,
        exact: raw.exact === true,
        within,
        reason: typeof raw.reason === 'string' ? raw.reason.slice(0, 300) : '',
    };
};

/**
 * @param {Scope | null | undefined} scope
 */
const scopeOptions = (scope) => (scope?.name ? { name: scope.name } : {});

/**
 * Arma el locator real de Playwright a partir de la propuesta validada.
 * @param {import('@playwright/test').Page} page
 * @param {Proposal} p
 * @returns {import('@playwright/test').Locator}
 */
const buildLocator = (page, p) => {
    const root = p.within
        ? page.getByRole(/** @type {any} */ (p.within.role), scopeOptions(p.within))
        : page;
    const exact = p.exact === true;
    switch (p.strategy) {
        case 'role':
            return root.getByRole(/** @type {any} */ (p.role), {
                ...(p.value ? { name: p.value } : {}),
                exact,
            });
        case 'label':
            return root.getByLabel(/** @type {string} */ (p.value), { exact });
        case 'text':
            return root.getByText(/** @type {string} */ (p.value), { exact });
        case 'placeholder':
            return root.getByPlaceholder(/** @type {string} */ (p.value), { exact });
        default:
            return root.getByTestId(/** @type {string} */ (p.value));
    }
};

/**
 * Código listo para pegar en el archivo de locators. Se arma por partes, sin
 * reemplazos de texto sobre el resultado, para no alterar los valores citados.
 * @param {Proposal} p
 */
const toSource = (p) => {
    const q = (/** @type {string} */ s) => JSON.stringify(s);
    /** @param {string[]} parts */
    const opts = (parts) => (parts.length ? `, { ${parts.join(', ')} }` : '');
    const prefix = p.within
        ? `getByRole(${q(p.within.role)}${opts(p.within.name ? [`name: ${q(p.within.name)}`] : [])}).`
        : '';
    const exact = p.exact ? ['exact: true'] : [];
    const value = /** @type {string} */ (p.value);
    let call;
    switch (p.strategy) {
        case 'role':
            call = `getByRole(${q(/** @type {string} */ (p.role))}${opts([...(p.value ? [`name: ${q(value)}`] : []), ...exact])})`;
            break;
        case 'label':
            call = `getByLabel(${q(value)}${opts(exact)})`;
            break;
        case 'text':
            call = `getByText(${q(value)}${opts(exact)})`;
            break;
        case 'placeholder':
            call = `getByPlaceholder(${q(value)}${opts(exact)})`;
            break;
        default:
            call = `getByTestId(${q(value)})`;
    }
    return `getPage().${prefix}${call}`;
};

module.exports = { parseProposal, buildLocator, toSource, STRATEGIES };
