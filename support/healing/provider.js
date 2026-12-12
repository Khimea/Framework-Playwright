/**
 * Cliente mínimo para el modelo, sin SDKs: Anthropic (Messages API) y
 * OpenAI o cualquier API compatible (/chat/completions).
 * La clave solo viaja en el header; nunca se loguea.
 */

const REQUEST_TIMEOUT_MS = 30_000;

/**
 * @param {{ system: string, user: string }} prompt
 * @param {ReturnType<typeof import('./config').readConfig>} cfg
 * @param {typeof fetch} [fetchImpl]
 * @returns {Promise<string>} texto de la respuesta
 */
const askModel = async (prompt, cfg, fetchImpl = fetch) => {
    if (!cfg.known && !cfg.baseUrl) {
        throw new Error(
            `HEALING_PROVIDER="${cfg.provider}" no es anthropic ni openai: indicá HEALING_BASE_URL para usar una API compatible con OpenAI`
        );
    }
    if (!cfg.apiKey) throw new Error(`Falta la clave del modelo: definí ${cfg.keyVar}`);
    if (!cfg.model) throw new Error('Falta HEALING_MODEL para este proveedor');

    const anthropic = cfg.provider === 'anthropic';
    const url = anthropic ? `${cfg.baseUrl}/v1/messages` : `${cfg.baseUrl}/chat/completions`;
    /** @type {Record<string, string>} */
    const headers = anthropic
        ? {
              'content-type': 'application/json',
              'x-api-key': cfg.apiKey,
              'anthropic-version': '2023-06-01',
          }
        : { 'content-type': 'application/json', authorization: `Bearer ${cfg.apiKey}` };
    const body = anthropic
        ? {
              model: cfg.model,
              max_tokens: 400,
              system: prompt.system,
              messages: [{ role: 'user', content: prompt.user }],
          }
        : {
              model: cfg.model,
              max_tokens: 400,
              messages: [
                  { role: 'system', content: prompt.system },
                  { role: 'user', content: prompt.user },
              ],
          };

    const res = await fetchImpl(url, {
        method: 'POST',
        headers,
        body: JSON.stringify(body),
        signal: AbortSignal.timeout(REQUEST_TIMEOUT_MS),
    });
    if (!res.ok) {
        // Solo el status y un trozo del cuerpo del error; nunca los headers.
        const raw = (await res.text()).slice(0, 200);
        // Un proxy o proveedor compatible podría reflejar la clave en el error.
        const detail = cfg.apiKey ? raw.split(cfg.apiKey).join('[redacted]') : raw;
        throw new Error(`El modelo respondió ${res.status}: ${detail}`);
    }
    /** @type {any} */
    const json = await res.json();
    const text = anthropic
        ? json?.content?.find((/** @type {any} */ b) => b.type === 'text')?.text
        : json?.choices?.[0]?.message?.content;
    if (typeof text !== 'string') throw new Error('Respuesta del modelo sin texto');
    return text;
};

module.exports = { askModel };
