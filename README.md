# Framework-Playwright

Framework de automatización web en JavaScript (CommonJS) con **Playwright**, **Cucumber** (Gherkin) y **Allure**. Los tests de ejemplo corren contra [Demoblaze](https://www.demoblaze.com).

## Qué incluye

- Playwright para manejar el navegador (Chromium, Firefox, WebKit y emulación mobile).
- Escenarios en Gherkin con Cucumber.
- Patrón **LAT** (Locators, Actions, Tasks), organizado por página.
- Reporte Allure con captura del paso fallido, screenshots, video y traza.
- **Self-healing** opcional de locators con un modelo de IA (Anthropic, OpenAI o compatible).
- Alias de módulos y `jsconfig.json` para el autocompletado del editor.
- ESLint y Prettier.
- Workflows de GitHub Actions: push, ejecución manual, todos los navegadores y mobile.

## Requisitos

| Qué | Detalle |
|---|---|
| Node.js | 20 o superior (CI usa 24) |
| Navegadores de Playwright | `npx playwright install` |
| Java | Solo para generar el reporte Allure |

## Instalación

```bash
git clone https://github.com/Khimea/Framework-Playwright.git
cd Framework-Playwright
npm install
npx playwright install
cp .env.example .env     # en PowerShell: Copy-Item .env.example .env
```

Completá `.env` con la URL del sistema bajo prueba (`WEB_URL`). Para Demoblaze: `https://www.demoblaze.com`.

## Patrón LAT: Locators, Actions, Tasks

El código se organiza **por página**, no por flujo. Todos los archivos de una página comparten nombre (`home.*`, `product.*`, `cart.*`) y se reparten en tres capas, más los steps que las conectan al Gherkin.

```
Feature (Gherkin)  ->  Steps  ->  Task  ->  Actions  ->  Locators  ->  Página
   qué se prueba       pegamento  orquesta   interactúa   dónde está
                                  y valida   con la UI    cada elemento
```

| Capa | Archivo | Responsabilidad | Reglas |
|---|---|---|---|
| **L**ocators | `src/locators/<pagina>.locators.js` | Dice **dónde** está cada elemento. | Solo selectores. Cada locator es una función `() => getPage().getByRole(...)`. Sin lógica de negocio. |
| **A**ctions | `src/actions/<pagina>.actions.js` | Dice **cómo** se interactúa con la UI (click, fill, navegar). | Usa locators. **Sin `expect`**. Un método, una interacción. |
| **T**asks | `src/tasks/<pagina>.task.js` | Combina actions en flujos y **valida** el resultado. | Extiende la clase de actions de la misma página. Acá viven los `expect`. Se exporta como instancia. |
| Steps | `src/steps/<pagina>.Steps.js` | Conecta el texto Gherkin con un task. | Sin selectores ni lógica; solo llama al task. |

Ejemplo mínimo (login):

```js
// src/locators/login.locators.js
require('module-alias/register');
const { getPage } = require('@session');
const locators = {
    usernameInput: () => getPage().getByLabel('Usuario'),
    loginButton: () => getPage().getByRole('button', { name: 'Login' }),
    welcome: () => getPage().getByRole('heading', { name: 'Bienvenido' }),
};
module.exports = { locators };

// src/actions/login.actions.js
require('module-alias/register');
const { getPage } = require('@session');
const elements = require('@locators/login.locators').locators;
class actions {
    async typeUsername(value) { await elements.usernameInput().fill(value); }
    async clickLogin() { await elements.loginButton().click(); }
}
module.exports = { actions };

// src/tasks/login.task.js
require('module-alias/register');
const { expect } = require('@playwright/test');
const { actions } = require('@actions/login.actions');
const elements = require('@locators/login.locators').locators;
class LoginTask extends actions {
    async loginAs(user) { await this.typeUsername(user); await this.clickLogin(); }
    async validateLogin() { await expect(elements.welcome()).toBeVisible(); }
}
module.exports = new LoginTask();

// src/steps/login.Steps.js
require('module-alias/register');
const { When, Then } = require('@cucumber/cucumber');
const login = require('@tasks/login.task');
When(/^Ingresar como (.*)$/, async (user) => login.loginAs(user));
Then('Validar acceso exitoso', async () => login.validateLogin());
```

**Por qué esta separación:**

- Si cambia un selector, se toca **un solo lugar** (el locator).
- Si cambia cómo se hace una interacción, se toca la action y todos los flujos la heredan.
- Si cambia el flujo de negocio, se toca el task; los selectores no se enteran.
- Las aserciones están todas en los tasks, así que un fallo siempre tiene el mismo origen.

### Por qué los locators son funciones y no texto

Cada locator se escribe como una función flecha:

```js
product: (name) => getPage().getByRole('link', { name, exact: true }),
```

y no como un texto (`product: 'Samsung galaxy s7'`) ni como una variable ya resuelta (`product = getPage().getByRole('link', ...)`). El motivo:

- **La página no existe cuando se carga el archivo.** El hook `Before` crea una página nueva por escenario. Un locator resuelto al importar el módulo fallaría o quedaría atado a la página de un escenario anterior.
- **La función se evalúa al usarla**, con la página activa en ese momento. Si una acción abre un popup y el hook cambia la página de la sesión, el locator siguiente ya apunta a la página correcta.
- **Permite locators con parámetros**, por ejemplo `row: (name) => getPage().getByRole('row', { name })`.
- **Permite usar `getByRole`, `getByText`, `filter`**, que no se pueden guardar como un simple texto.

Con un texto también se podría trabajar, pero habría que escribir `getPage().getByRole(...)` en cada uso y se perderían las dos últimas ventajas.


### Cómo escribir locators

Se busca el elemento **como lo percibe el usuario**, no por cómo está construido el HTML. Orden de preferencia:

| # | Locator | Cuándo | Ejemplo |
|---|---|---|---|
| 1 | `getByRole(rol, { name })` | Botones, links, campos, títulos, diálogos, tablas. Es la primera opción. | `getByRole('button', { name: 'Purchase' })` |
| 2 | `getByLabel(texto)` | Campos de formulario con `<label>`. | `getByLabel('Usuario')` |
| 3 | `getByPlaceholder(texto)` | Campos sin label pero con placeholder. | `getByPlaceholder('Buscar')` |
| 4 | `getByText(texto)` | Texto que no tiene rol (mensajes, párrafos). | `getByText('Sin resultados')` |
| 5 | `getByTestId(id)` | Cuando el equipo de desarrollo agrega `data-testid`. Es el más estable si no hay nombre accesible. | `getByTestId('cart-total')` |
| 6 | `locator(css)` | **Último recurso**, cuando nada de lo anterior sirve. Preferí un `#id` estable y evitá clases de estilo o posiciones. | `locator('#cartur')` |

Reglas prácticas:

- **Acotar con un contenedor** cuando un nombre se repite: `getByRole('navigation').getByRole('link', { name: 'Cart' })` distingue el link de la barra del botón "Add to cart". Lo mismo con `getByRole('dialog', { name: '...' })` para un formulario modal.
- **`exact: true`** cuando un nombre es parte de otro (`'Samsung galaxy s7'` no debe coincidir con otro producto que lo contenga).
- **Parametrizar** los elementos que se repiten (un producto, una fila, un link del menú) en vez de un locator por cada uno.
- **No usar clases de estilo** (`.card-title`, `.btn-primary`) ni cadenas largas de CSS (`#tbodyid > div.row > div > a`): se rompen con cualquier rediseño. Una vez, además, `.card-title` apuntaba al `<h4>` que ocupa todo el ancho de la tarjeta y el click caía fuera del link en mobile.
- Para descubrir el nombre accesible de un elemento: `await locator.ariaSnapshot()` o el Inspector (`npx playwright codegen <url>`).

**Para agregar una página nueva:** creá los cuatro archivos con el mismo nombre (`<pagina>.locators.js`, `.actions.js`, `.task.js`, `.Steps.js`) y `features/<pagina>.feature`. `cucumber.js` los carga solos por glob, sin registrar nada.

## Páginas del proyecto

El ejemplo está segmentado por las páginas de Demoblaze. Cada una tiene sus cuatro archivos (`locators`, `actions`, `task`, `Steps`):

| Página | Qué cubre | Feature |
|---|---|---|
| `home` | Abrir la tienda, ver el catálogo, elegir un producto. | `features/home.feature` |
| `product` | Detalle del producto y alta en el carro (confirmación del alert). | `features/product.feature` |
| `cart` | Carrito, formulario de compra y confirmación. | `features/purchase.feature` (flujo completo) |
| `navbar` | Barra de navegación, común a todas las páginas (Home, Cart...). | usada desde los demás |

Un flujo que cruza páginas (como `purchase.feature`) no necesita un archivo propio en `src/`: reutiliza los steps de cada página. Los steps de Cucumber son globales, así que un `.feature` puede mezclar steps de `home`, `product`, `cart` y `navbar`. Lo que sí hay que cuidar es **no repetir el texto de un step** entre dos archivos de steps.

## Estructura

```
src/
  locators/   <pagina>.locators.js   selectores
  actions/    <pagina>.actions.js    interacciones (sin aserciones)
  tasks/      <pagina>.task.js       flujos y aserciones
  steps/      <pagina>.Steps.js      steps de Cucumber
features/     <pagina>.feature       escenarios en Gherkin
data/                                datos de prueba en JSON
support/
  TestHooks.js        hooks: abre y cierra el navegador, adjunta evidencia
  session.js          navegador, contexto y página activa del escenario (getPage, getContext...)
  browser.Config.js   lanza el navegador y arma el contexto según las variables de entorno
  utils.js            screenshots, videos, trazas
  expect.js           expect de Playwright con timeout propio (EXPECT_TIMEOUT)
  healing/            self-healing de locators (config, proveedor, validación, apply, resumen)
  reporting/          enriquecimiento de Allure (enrich.js) y portada de reportes (portal.js, portal.css)
  __tests__/          tests del framework (DEVICE/VIEWPORT, sesión, healing, reportes)
cucumber.js           carga automática de support, steps, locators, actions y tasks; reporter Allure
playwright.config.js  solo se usa para tomar dispositivos/viewports por nombre de proyecto
```

Alias de módulos (definidos en `package.json` y `jsconfig.json`; este último da el autocompletado y la navegación en el editor): `@locators`, `@actions`, `@tasks`, `@steps`, `@utils`, `@session`, `@expect`, `@healing`, `@data`.

### La sesión (`support/session.js`)

El navegador, el contexto y la página del escenario en curso viven en un único módulo, no en variables globales. El hook `Before` los carga y el resto del código los pide:

```js
const { getPage, getContext, getBrowser } = require('@session');
```

- **Error claro:** si se usa un locator o una action fuera de un escenario, falla con `No hay page activo: la sesión se abre en el hook Before...` en vez de un `undefined` difícil de rastrear.
- **Un solo punto de cambio:** si cambia cómo se obtiene la página, se toca `session.js` y nada más. También permite probar actions o tasks con otra página llamando a `setPage(...)`.
- **Popups:** si una acción abre una pestaña nueva, el hook llama a `setPage(popup)` y los locators siguientes ya apuntan a ella.
- `peekPage()`, `peekContext()` y `peekBrowser()` devuelven el valor o `null` sin lanzar error; los usan los hooks de limpieza y de evidencia.

## Variables de entorno

| Variable | Por defecto | Para qué sirve |
|---|---|---|
| `WEB_URL` | vacía | URL a la que navega `navigate()`. Si falta, lanza un error explícito. |
| `WEB_USERNAME` / `WEB_PASSWORD` | placeholders | Credenciales de prueba para los tests que las usen. |
| `HEADLESS` | ventana visible | `true` corre sin ventana. |
| `BROWSER_TYPE` | el del dispositivo, o `chromium` | `chromium`, `firefox` o `webkit`. Un iPhone corre en `webkit` salvo que lo fuerces. |
| `DEVICE` | sin definir (escritorio) | Dispositivo a emular: un proyecto de `playwright.config.js` (`MobileChrome`, `MobileSafari`) o cualquier dispositivo de Playwright (`Pixel 7`, `iPhone 14`, `iPad Pro 11`). Si no existe, falla con un mensaje claro. |
| `VIEWPORT` | sin definir | `ANCHOxALTO` (ej. `390x844`). Fuerza el tamaño de pantalla para probar responsive sin emular un dispositivo; con `DEVICE` pisa su tamaño. |
| `VIDEO` | desactivado | `true` graba un video por escenario en `output/videos/`. |
| `SCREENSHOT` | desactivado | `true` guarda captura al final de cada escenario. En un fallo se guarda siempre. |
| `TRACE` | desactivado | `true` activa trazas de Playwright; se guardan solo si el escenario falla. |
| `EXPECT_TIMEOUT` | `15000` | Milisegundos que esperan las aserciones (`expect`). Fuera del runner de Playwright el valor por defecto sería de 5 s. |
| `BLOCK_ADS` | desactivado | `true` aborta requests a redes de publicidad conocidas. |
| `IGNORE_HTTPS_ERRORS` | `false` | `true` acepta certificados inválidos. Solo para ambientes de prueba con certificado propio. |

Todas las variables se leen al ejecutar, así que funcionan tanto desde el entorno del proceso (`cross-env`, CI) como desde `.env`.

## Correr los tests

```bash
npm test                        # todos los features; deja output/report.json
npm run test:debug              # igual, con progreso en consola (también deja datos de Allure)
npm run test:local              # ventana visible, video y screenshots; genera el reporte
npm run test:headless           # sin ventana, video y screenshots; genera el reporte
npm run test:mobile             # MobileChrome (Pixel 5), headless; genera el reporte
npm run test:responsive         # escritorio con viewport 390x844; genera el reporte
npm run test:smoke              # solo @smoke: los escenarios críticos, rápido
npm run test:a11y               # solo @a11y: chequeo de accesibilidad
npm run test:tag -- "@smoke"    # solo escenarios con ese tag
npm run test:parallel           # 3 workers en paralelo (cada uno es un proceso aparte)
npm run test:ci                 # como CI: reintenta 1 vez un escenario que falle
```

### Smoke y regresión (`@smoke` / `@regression`)

Todos los features llevan `@regression`. Los escenarios críticos llevan además `@smoke` (a nivel de escenario): hoy el catálogo básico y el flujo completo de compra. Es el subconjunto que responde "¿está en pie lo esencial?" en segundos.

| Qué corre | Cuándo | Cómo |
|---|---|---|
| `@smoke` | en cada pull request hacia `main` (`on-Smoke.yml`) y a mano | `npm run test:smoke` |
| `@regression` (todo) | en cada push a `main` | `npm run test:ci` |

El workflow de smoke no recibe secrets y corre con el healing apagado, porque los pull requests desde forks no tienen acceso a ellos. No publica en Pages. Para sumar un escenario al smoke, ponele `@smoke` encima del `Scenario`; mantené el conjunto corto.

## Pruebas mobile y responsive

Se eligen solo con variables de entorno, sin tocar código:

```bash
# Emular un dispositivo (usa su navegador, viewport, user agent y touch)
DEVICE=MobileChrome npm test              # Pixel 5 en chromium
DEVICE="iPhone 14" npm test               # corre en webkit
DEVICE="Pixel 7" BROWSER_TYPE=chromium npm test

# Solo probar un tamaño de pantalla (breakpoints), sin emular dispositivo
VIEWPORT=390x844 npm test

# Un dispositivo con otro tamaño
DEVICE="Pixel 7" VIEWPORT=600x900 npm test
```

En PowerShell: `$env:DEVICE="iPhone 14"; npm test`. La lista completa de dispositivos está en la [documentación de Playwright](https://playwright.dev/docs/emulation#devices). Los dispositivos Apple necesitan `npx playwright install webkit`.

En CI, los workflows manuales reciben `DEVICE` como entrada (`chromium`, `MobileChrome` o `MobileSafari`).

## Self-healing de locators

Cuando un locator deja de encontrar su elemento (por ejemplo, cambió el texto de un botón), el framework puede pedirle a un modelo de IA un locator de reemplazo, validarlo contra la página real y reintentar la acción. **Está apagado por defecto** y solo actúa cuando algo falla.

### Cómo funciona

1. Las actions llaman a `healing.run('<pagina>.<locator>', locator, operación)` en lugar de usar el locator directo.
2. Si el elemento no aparece en `HEALING_WAIT_MS` (o hay más de uno), se manda al modelo el snapshot de accesibilidad de la página, **con los valores de los campos de texto, los correos y los números largos enmascarados**, y el locator roto.
3. El modelo responde un JSON con un `getByRole`, `getByLabel`, `getByPlaceholder`, `getByText` o `getByTestId`. **Nunca se ejecuta código del modelo**: el JSON se valida contra esa lista cerrada y se arma con la API de Playwright.
4. El candidato debe resolver a **exactamente un elemento visible** y **conservar el rol del original** (si el locator roto era un `button`, el reemplazo tiene que ser un `button`). Si es así, se reintenta la acción y, solo si la acción termina bien, se guarda el heal en una caché (`output/healing/cache.json`, por sitio, página y locator roto) para no pagar dos veces por el mismo problema. Si no hay candidato, la operación sigue como si el healing no existiera.
5. Todo lo curado queda registrado: se adjunta al reporte Allure, se escribe en `output/healing/report-<pid>.json` con el código sugerido, y en CI aparece en el resumen del run. **Un test curado pasa con aviso, no limpio.**

### Activarlo en local

En `.env`:

```env
HEALING=true
HEALING_PROVIDER=anthropic        # anthropic | openai | otro con HEALING_BASE_URL
ANTHROPIC_API_KEY=sk-ant-...      # o OPENAI_API_KEY (+ HEALING_MODEL)
```

Con `HEALING_APPLY=true` el framework además **reescribe el locator roto** en `src/locators/<pagina>.locators.js` (solo locators sin parámetros) y le da formato con Prettier. Usa un archivo de lock, así que es seguro con `test:parallel`. Revisá el cambio con `git diff` antes de commitear. En CI se ignora: solo reporta.

### Probarlo en dos minutos

1. Activá el healing en `.env` como se muestra arriba.
2. Rompé un locator a propósito, por ejemplo en `src/locators/cart.locators.js` cambiá `'Place Order'` por `'Place Ordr'`.
3. Corré `npm run test:headless`.
4. En la consola tiene que aparecer una línea como esta, y el escenario pasa:

```text
[healing] cart.placeOrderButton: getByRole('button', { name: 'Place Ordr' }) -> getByRole('button', { name: 'Place Order', exact: true }) (model)
```

5. Revisá lo que decidió el modelo en `output/healing/report-<pid>.json` (locator original, curado, código sugerido y el motivo en lenguaje natural) o en el adjunto del escenario en el reporte Allure.
6. Devolvé el locator a su valor original. La segunda corrida con el mismo locator roto sale de la caché (`(cache)`) y no vuelve a consultar al modelo.

Con `HEALING_APPLY=true` el paso 6 no hace falta de la misma forma: el framework deja corregido el archivo y lo revisás con `git diff`.

### Si no funciona

| Mensaje | Causa |
|---|---|
| `Falta la clave del modelo: definí ANTHROPIC_API_KEY` | La variable está vacía o no se cargó desde `.env`. |
| `Falta HEALING_MODEL para este proveedor` | Con OpenAI u otro proveedor el modelo es obligatorio. |
| `El modelo respondió 401` | Clave inválida o sin permisos. |
| `se alcanzó HEALING_MAX_CALLS` | Se agotó el tope de consultas del proceso. Subí el valor o revisá por qué falla tanto. |
| `el modelo propuso otro tipo de elemento; se descarta` | La guarda de rol rechazó el reemplazo. El test falla con el error original, como si el healing no existiera. |
| El test falla igual, sin línea `[healing]` | El elemento no apareció dentro de `HEALING_WAIT_MS` y no hubo candidato válido, o el fallo está en una validación `expect` (esas no se curan). |

### Activarlo en CI

1. En el repositorio, `Settings → Secrets and variables → Actions`, creá el **secret** `ANTHROPIC_API_KEY`.
2. Creá la **variable** `HEALING` con el valor `true` (y opcionalmente `HEALING_FAIL_ON_HEAL=true`).

Los workflows ya pasan esas tres cosas al paso de tests. Sin la variable `HEALING`, el healing queda apagado aunque el secret exista. Los pull requests de forks no reciben secrets, así que ahí no corre.

### Variables

| Variable | Default | Qué hace |
|---|---|---|
| `HEALING` | `false` | Enciende el self-healing. |
| `HEALING_PROVIDER` | `anthropic` | `anthropic`, `openai` u otro nombre con `HEALING_BASE_URL` (API compatible con OpenAI). |
| `ANTHROPIC_API_KEY` / `OPENAI_API_KEY` | | Clave del proveedor. `HEALING_API_KEY` pisa a ambas. |
| `HEALING_MODEL` | `claude-haiku-5-5` (Anthropic) | Obligatorio con OpenAI u otros. |
| `HEALING_BASE_URL` | la del proveedor | Para APIs compatibles u otro endpoint. |
| `HEALING_WAIT_MS` | `15000` | Cuánto espera el elemento antes de intentar curar. |
| `HEALING_MAX_CALLS` | `5` | Tope de consultas al modelo por proceso (control de gasto). |
| `HEALING_FAIL_ON_HEAL` | `false` | Si es `true`, el escenario falla cuando algo se curó. Recomendado en CI. |
| `HEALING_APPLY` | `false` | Reescribe el locator en el código (solo local). |

### Qué tener en cuenta

- **Puede ocultar un bug real.** Si un botón desapareció de verdad, el modelo podría proponer otro elemento parecido y el test pasaría cuando debería fallar. Por eso el heal siempre se reporta, y `HEALING_FAIL_ON_HEAL=true` hace que CI lo trate como falla.
- **Privacidad.** Se envía a un servicio externo el snapshot de accesibilidad de la página. Se enmascaran los campos de texto, los correos y los números largos, pero **el resto del texto visible viaja tal cual**. No lo uses con aplicaciones cuyo contenido no pueda salir de tu red.
- **Contenido hostil.** El texto de la página es dato no confiable y el prompt se lo indica al modelo, pero ninguna instrucción es infalible. Lo que protege de verdad es que la propuesta se valida (lista cerrada, un solo elemento visible, mismo rol) y que todo heal queda reportado.
- **Qué cubre.** Cura las operaciones de las actions (`click`, `fill`). Las validaciones con `expect` en los tasks no se curan: si fallan, fallan.

## Reporte Allure

Cada corrida escribe los datos crudos en `output/allure-results/`. Para convertirlos en HTML:

```bash
npm run generate-report               # genera output/allure-report
npx allure open output/allure-report  # lo sirve en un servidor local
```

`test:local`, `test:headless` y `test:mobile` ya encadenan `generate-report`. `npm test` solo deja los datos crudos.

### Qué agrega el framework al reporte

`generate-report` primero corre `support/reporting/enrich.js`, que enriquece los resultados antes de que Allure los convierta en HTML:

| Qué | Dónde se ve | Cómo |
|---|---|---|
| **Ambiente de la corrida** (navegador, dispositivo, viewport, URL, versiones de Node, Playwright y Cucumber, commit, rama, estado del self-healing) | Pestaña *Overview* → Environment | `environment.properties`. El navegador y el dispositivo salen de los propios resultados, no del entorno del paso que genera el reporte. |
| **Quién lo ejecutó**, con link al run de CI | *Overview* → Executors | `executor.json` (GitHub Actions o ejecución local). |
| **Categorías de fallos** | Pestaña *Categories* | `categories.json` clasifica cada fallo: *Locator curado (revisar)*, *Locator roto o ambiguo*, *Aserción fallida*, *Red o timeout*, *Configuración o entorno*, y al final los *Defectos del producto/test* de Allure. Gana la primera que coincide. |
| **Parámetros por escenario** (Navegador, Dispositivo, Viewport) | Detalle de cada test | Los hooks publican `ALLURE_LABEL_*` y el generador los pasa a parámetros. |
| **Agrupación por epic, story y severity** | Pestaña *Behaviors* y filtros | Tags de Gherkin, ver abajo. |
| **Evidencia de self-healing** | Tag `self-healed` y adjunto HTML en el step que se curó | Muestra el locator roto, el curado, el código sugerido y el motivo del modelo. |

**Etiquetas de Gherkin que Allure entiende** (se declaran en `cucumber.js`):

```gherkin
@epic:Compras @severity:blocker
Feature: Compra - Flujo completo de compra
```

| Tag | Etiqueta de Allure |
|---|---|
| `@epic:<valor>` | `epic` |
| `@story:<valor>` | `story` |
| `@severity:<blocker\|critical\|normal\|minor\|trivial>` | `severity` |
| `@owner:<valor>` | `owner` |

Los tags no llevan espacios: usá guiones (`@story:Flujo-completo`). Los demás tags (`@smoke`, `@regression`) siguen apareciendo como tags normales.

**Por qué los datos del reporte no se registran desde un hook:** dentro de un hook `Before` o `After`, Allure asocia lo que registrás al hook y no al test. Por eso el self-healing anota el reporte desde la acción (que corre dentro de un step) y el navegador y el dispositivo viajan como variables `ALLURE_LABEL_*`.

Qué queda en `output/`:

```
report.json         resultado de Cucumber
allure-results/     datos crudos de Allure
allure-report/      reporte HTML
screenshots/        capturas (siempre en fallos)
videos/             grabaciones (VIDEO=true)
traces/             trazas de escenarios fallidos (TRACE=true)
```

En un paso fallido el hook adjunta la captura al propio paso, además de la de fin de escenario.

## Accesibilidad (axe-core)

Un step reutilizable analiza la página activa con [axe-core](https://github.com/dequelabs/axe-core) (reglas WCAG 2.0 A y AA) y adjunta el resultado al escenario en Allure: un JSON y una tabla con la regla, el impacto, la ayuda y los selectores de los nodos afectados.

```gherkin
@a11y @epic:Accesibilidad @severity:minor
Scenario: La home no tiene violaciones de accesibilidad
  Given Dirigirse a demoblaze website
  Then La página no tiene violaciones de accesibilidad
```

| Variable | Valores | Qué hace |
|---|---|---|
| `A11Y_MODE` | `report` (por defecto) \| `strict` | `report` adjunta el resultado y **no falla**. `strict` falla si hay violaciones a partir del umbral. |
| `A11Y_FAIL_IMPACT` | `minor` \| `moderate` \| `serious` (por defecto) \| `critical` | Impacto mínimo que hace fallar en `strict`. |

También existe `Then La página no tiene violaciones de accesibilidad de impacto "critical"`, que falla siempre (sin importar `A11Y_MODE`) si hay violaciones de ese impacto o mayor.

**Qué tener en cuenta:**
- axe detecta solo una parte de los problemas de accesibilidad (se suele citar entre el 30 % y el 40 %). No reemplaza una revisión manual.
- Demoblaze tiene hoy tres reglas con violaciones: `color-contrast` (18 nodos), `link-name` (9) e `image-alt` (2, crítica). Por eso el modo por defecto es `report`: así un sitio con deuda previa no deja todo en rojo. Subí a `strict` cuando el sitio esté limpio o fijá el umbral.
- Esperá a que la página termine de cargar antes de analizar (por ejemplo, validando que el catálogo muestre un producto): si analizás a medias, el resultado cambia de una corrida a otra.
- El chequeo se puede poner en cualquier punto de un flujo: la sesión sigue apuntando a tu página (axe abre una página en blanco que el framework ignora).

## Calidad de código

```bash
npm run lint          # ESLint
npm run lint:fix
npm run format        # Prettier
npm run format:check
npm run typecheck     # tsc sobre el JS (checkJs), sin generar archivos
npm run test:unit     # tests del framework (node:test), sin navegador
```

- **Pre-commit (husky + lint-staged):** al hacer `git commit`, los `.js` y `.json` que cambiaste pasan por ESLint (con `--fix`) y Prettier. Se instala solo con `npm install` (script `prepare`).
- **Tests del framework:** `support/__tests__/` cubre cómo se resuelven `DEVICE`, `VIEWPORT` y `BROWSER_TYPE` y el comportamiento de la sesión. Corren en menos de un segundo porque no abren un navegador.
- **Reintentos:** `test:ci` usa `--retry 1`: un escenario que falla se repite una vez y el reporte lo marca como reintentado. Sirve para absorber fallas intermitentes sin esconderlas.
- **Paralelo:** `test:parallel` reparte los escenarios entre 3 procesos. `session.js` es seguro porque cada worker tiene su propio estado.

## CI (GitHub Actions)

| Workflow | Cuándo | Qué hace |
|---|---|---|
| `quality.yml` | push a `main` y pull requests | Lint, formato, typecheck y tests del framework. Falla antes de abrir navegadores. |
| `on-Push-Regression.yml` | push a `main` | Corre en chromium, firefox y webkit, sube la evidencia y publica el reporte Allure en GitHub Pages. |
| `on-Smoke.yml` | pull requests hacia `main` y manual | Solo `@smoke`, en chromium. Sin secrets y con el healing apagado. |
| `on-Dispatch.yml` | manual | Elegís dispositivo, video y capturas. |
| `on-Dispatch_AllBrowsers.yml` | manual | Todos los navegadores. |
| `on-Dispatch_Mobile.yml` | manual | MobileChrome / MobileSafari. |

- **Evidencia aunque falle:** el reporte, las capturas y los videos se suben siempre, incluso si los tests fallan.
- **Portada y reportes en Pages:** cada push publica en `https://<usuario>.github.io/<repositorio>/` una **portada** con el estado de los tres navegadores de un vistazo y, debajo, un reporte Allure completo por navegador (`chromium/`, `firefox/`, `webkit/`) con el historial de corridas anteriores. Requiere Pages habilitado con la fuente "GitHub Actions".
- **La portada** (`support/reporting/portal.js`) es una página estática generada a partir de los resultados: escenarios pasados y fallados, curados por self-healing, intermitentes (pasaron tras un reintento), duración, el motivo de cada fallo y el link al run. Si hay fallos, el botón principal lleva al reporte del primer navegador que falló. Soporta modo oscuro y claro, respeta `prefers-reduced-motion` y no usa JavaScript. Para probarla en local: `node support/reporting/portal.js <carpeta-con-<navegador>-reportes> <salida>`.
- **Duración por escenario y tendencia:** la portada lista, por navegador, cada escenario con su duración (la del intento final; si hubo reintentos lo indica), ordenados del más lento al más rápido, y el total. Cada corrida guarda las últimas 20 duraciones de cada escenario en `performance-history.json`, publicado junto al sitio y recuperado en la corrida siguiente. Un escenario se marca **lento** si supera 1,5 veces la mediana de su historial y además la diferencia pasa los 3 s (hacen falta 3 ejecuciones previas; sin historial no hay marcas). La marca es texto ("lento +X s"), no solo color, y se acompaña de un mini gráfico de tendencia. Solo cuentan los escenarios que pasaron, para que un timeout no distorsione la mediana. Si renombrás un escenario, arranca historial nuevo. Los umbrales son constantes en `support/reporting/history.js`. Para probarlo en local: `node support/reporting/portal.js <resultados> <salida> [historial-previo.json]` y `node support/reporting/history.js <resultados> <historial-previo.json> <historial-nuevo.json>`.
- **Qué se publica y quién lo ve:** el sitio de Pages incluye el reporte Allure completo: nombres de escenarios, mensajes de error, capturas de pantalla, videos adjuntos, URLs, el commit y el nombre del equipo que corrió (labels `host` y `thread`). En un repositorio público, ese sitio es público. Está bien para una app de demostración como Demoblaze; si probás una aplicación con datos sensibles, no publiques en Pages: usá un repositorio privado con Pages restringido, o dejá solo los artefactos del run.
- **Dependabot:** `.github/dependabot.yml` abre PRs semanales para actualizar las actions y las dependencias de npm, así los workflows no quedan desactualizados.

Los workflows definen `WEB_URL` en su bloque `env`, porque `.env` no se versiona. Para apuntar a otro ambiente, cambiá ese valor en el YAML o usá una variable del repositorio.

## Contribución

1. Hacé un fork y creá una rama: `git checkout -b feature/nueva-caracteristica`.
2. Seguí el patrón LAT y corré `npm run lint` antes de subir.
3. Abrí un pull request.

## Licencia

[MIT](https://opensource.org/licenses/MIT)
