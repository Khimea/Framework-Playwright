/**
 * HEALING_APPLY=true: reescribe el locator roto en su archivo de locators.
 * Solo se usa en local (nunca en CI) y solo para locators sin parámetros:
 * uno con parámetros, como product(name), quedaría fijado a un valor concreto.
 */
const fs = require('fs');
const path = require('path');
const vm = require('vm');

/**
 * Busca `key: () => <expresión>` y devuelve el rango de la expresión.
 * Recorre el texto respetando strings y paréntesis, hasta la coma o la llave que cierra.
 * @param {string} source
 * @param {string} key
 * @returns {{ start: number, end: number } | null} null si no existe o tiene parámetros
 */
const findExpression = (source, key) => {
    const head = new RegExp(`^[ \\t]*${key}:\\s*\\(\\s*\\)\\s*=>\\s*`, 'm').exec(source);
    if (!head) return null;
    const start = head.index + head[0].length;
    let depth = 0;
    /** @type {string | null} */
    let quote = null;
    for (let i = start; i < source.length; i++) {
        const c = source[i];
        if (quote) {
            if (c === '\\') i++;
            else if (c === quote) quote = null;
            continue;
        }
        if (c === '/' && source[i + 1] === '*') {
            const close = source.indexOf('*/', i + 2);
            if (close === -1) return null;
            i = close + 1;
            continue;
        }
        if (c === '/' && source[i + 1] === '/') {
            const eol = source.indexOf('\n', i);
            if (eol === -1) return null;
            i = eol;
            continue;
        }
        if (c === "'" || c === '"' || c === '`') quote = c;
        else if ('([{'.includes(c)) depth++;
        else if (')]}'.includes(c)) {
            if (depth === 0) return { start, end: i };
            depth--;
        } else if (c === ',' && depth === 0) return { start, end: i };
    }
    return null;
};

/**
 * @param {string} source contenido del archivo de locators
 * @param {string} key nombre del locator dentro del objeto `locators`
 * @param {string} expression código nuevo
 * @returns {string | null} el archivo reescrito, o null si no se pudo ubicar el locator
 */
const rewrite = (source, key, expression) => {
    const range = findExpression(source, key);
    if (!range) return null;
    const next = source.slice(0, range.start) + expression + source.slice(range.end);
    new vm.Script(next); // lanza si el resultado no es JavaScript válido
    return next;
};

/**
 * Lock por archivo entre procesos (creación exclusiva), con reintentos y
 * limpieza de locks viejos que dejó un proceso caído.
 * @param {string} lockPath
 * @returns {Promise<() => void>}
 */
const acquireLock = async (lockPath) => {
    for (let attempt = 0; attempt < 100; attempt++) {
        try {
            const fd = fs.openSync(lockPath, 'wx');
            fs.closeSync(fd);
            return () => fs.rmSync(lockPath, { force: true });
        } catch (error) {
            if (/** @type {NodeJS.ErrnoException} */ (error).code !== 'EEXIST') throw error;
            try {
                if (Date.now() - fs.statSync(lockPath).mtimeMs > 30_000) fs.rmSync(lockPath);
            } catch {
                // otro proceso lo liberó entre medio
            }
            await new Promise((resolve) => setTimeout(resolve, 50));
        }
    }
    throw new Error(`No se pudo obtener el lock de ${lockPath}`);
};

/**
 * @param {string} name "<pagina>.<locator>", por ejemplo "cart.placeOrderButton"
 * @param {string} expression
 * @param {string} [root] raíz del proyecto
 * @returns {Promise<{ applied: boolean, file?: string, reason?: string }>}
 */
const applyToSource = async (name, expression, root = process.cwd()) => {
    const [page, key] = name.split('.');
    if (!/^[a-z][a-zA-Z0-9]*$/.test(page ?? '') || !/^[A-Za-z_]\w*$/.test(key ?? '')) {
        return { applied: false, reason: `nombre inválido: ${name}` };
    }
    const file = path.join(root, 'src', 'locators', `${page}.locators.js`);
    if (!fs.existsSync(file)) return { applied: false, reason: `no existe ${file}` };
    // Con --parallel hay varios procesos que pueden parchear el mismo archivo:
    // un lock evita que el último en escribir pise el cambio del otro.
    const release = await acquireLock(`${file}.lock`);
    try {
        return await patchFile(file, key, expression);
    } finally {
        release();
    }
};

/**
 * @param {string} file
 * @param {string} key
 * @param {string} expression
 * @returns {Promise<{ applied: boolean, file?: string, reason?: string }>}
 */
const patchFile = async (file, key, expression) => {
    const rewritten = rewrite(fs.readFileSync(file, 'utf8'), key, expression);
    if (rewritten === null) {
        return { applied: false, file, reason: 'locator con parámetros o no encontrado' };
    }
    let output = rewritten;
    try {
        const prettier = require('prettier');
        const options = (await prettier.resolveConfig(file)) ?? {};
        output = await prettier.format(rewritten, { ...options, filepath: file });
    } catch {
        // Sin prettier se deja el código como quedó: sigue siendo válido.
    }
    fs.writeFileSync(file, output);
    return { applied: true, file };
};

module.exports = { applyToSource, rewrite, findExpression };
