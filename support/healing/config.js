/**
 * Configuración del self-healing. Se lee en cada llamada (no al importar) para
 * que las variables de .env, cargado por TestHooks, ya estén disponibles.
 */

/** @param {string | undefined} value */
const isOn = (value) => ['true', '1', 'yes'].includes(String(value ?? '').toLowerCase());

/**
 * @param {string | undefined} value
 * @param {number} fallback
 */
const toInt = (value, fallback) => {
    const n = Number.parseInt(String(value ?? ''), 10);
    return Number.isFinite(n) && n >= 0 ? n : fallback;
};

const PROVIDERS = {
    anthropic: {
        keyVar: 'ANTHROPIC_API_KEY',
        baseUrl: 'https://api.anthropic.com',
        defaultModel: 'claude-haiku-5-5',
    },
    openai: {
        keyVar: 'OPENAI_API_KEY',
        baseUrl: 'https://api.openai.com/v1',
        defaultModel: '',
    },
};

/**
 * @param {NodeJS.ProcessEnv} [env]
 */
const readConfig = (env = process.env) => {
    const provider = String(env.HEALING_PROVIDER || 'anthropic').toLowerCase();
    const defaults = PROVIDERS[/** @type {'anthropic'|'openai'} */ (provider)];
    return {
        enabled: isOn(env.HEALING),
        provider,
        known: Boolean(defaults),
        apiKey: env.HEALING_API_KEY || (defaults ? env[defaults.keyVar] : '') || '',
        keyVar: defaults?.keyVar ?? 'HEALING_API_KEY',
        model: env.HEALING_MODEL || defaults?.defaultModel || '',
        baseUrl: (env.HEALING_BASE_URL || defaults?.baseUrl || '').replace(/\/+$/, ''),
        maxCalls: toInt(env.HEALING_MAX_CALLS, 5),
        waitMs: toInt(env.HEALING_WAIT_MS, 15000),
        failOnHeal: isOn(env.HEALING_FAIL_ON_HEAL),
        outputDir: env.HEALING_OUTPUT_DIR || 'output/healing',
    };
};

module.exports = { readConfig, isOn };
