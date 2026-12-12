# Framework-Playwright

`QA · AUTOMATION · AI-ASSISTED`

[![Test Regression on-push](https://github.com/Khimea/Framework-Playwright/actions/workflows/on-Push-Regression.yml/badge.svg?branch=main)](https://github.com/Khimea/Framework-Playwright/actions/workflows/on-Push-Regression.yml)
[![Quality](https://github.com/Khimea/Framework-Playwright/actions/workflows/quality.yml/badge.svg?branch=main)](https://github.com/Khimea/Framework-Playwright/actions/workflows/quality.yml)
[![Reporte en vivo](https://img.shields.io/badge/reporte-en%20vivo-0b6e66?style=flat-square)](https://khimea.github.io/Framework-Playwright/)
[![License: MIT](https://img.shields.io/badge/licencia-MIT-0b6e66?style=flat-square)](LICENSE)
[![Node.js](https://img.shields.io/badge/node-%E2%89%A520-339933?style=flat-square&logo=node.js&logoColor=white)](https://nodejs.org)
[![Playwright](https://img.shields.io/badge/Playwright-chromium%20%7C%20firefox%20%7C%20webkit-2ead33?style=flat-square&logo=playwright&logoColor=white)](https://playwright.dev)

Framework de automatización web en JavaScript (CommonJS) con **Playwright**, **Cucumber** (Gherkin) y **Allure**. Los tests de ejemplo corren contra [Demoblaze](https://www.demoblaze.com).

No es solo "hacer click y comparar texto": arma un flujo completo de calidad — patrón propio en capas, self-healing con IA, tests de API y de accesibilidad, regresión visual, CI en tres navegadores y un reporte publicado que cualquiera puede abrir sin credenciales.

```
PASS  patrón propio en capas (LAT), no un Page Object de manual
PASS  self-healing de locators con IA, con evidencia del cambio
PASS  tests de API, accesibilidad y regresión visual, no solo UI
PASS  CI en 3 navegadores + reporte público, sin credenciales
FAIL  login por API con cuenta real — depende de vos, no se oculta
```

Cada estado es real, generado por la última corrida en `main`, no ilustrativo. **[→ Ver el reporte completo](https://khimea.github.io/Framework-Playwright/)**:

[![Portada del reporte](docs/portal-screenshot.png)](https://khimea.github.io/Framework-Playwright/)

## Qué incluye

- **Patrón propio: LAT** (Locators, Actions, Tasks), organizado por página — ver [por qué, y cómo se compara con Page Object Model y Screenplay](#relación-con-pom-y-screenplay).
- **Self-healing de locators** con un modelo de IA (Anthropic, OpenAI o compatible): cuando un selector se rompe, lo repara solo y deja evidencia del cambio.
- **Tests de API** con el `request` de Playwright, sin abrir navegador, y **credenciales siempre enmascaradas** en el reporte.
- **Accesibilidad automática** con axe-core (WCAG 2 A/AA), con tarjeta propia en la portada.
- **Regresión visual** con comparación de imágenes (pixelmatch), sin depender del runner nativo de Playwright.
- **Multiambiente** (`ENV=qa`, `stage`...): URL y datos de prueba por ambiente, con la misma suite.
- **Reporte Allure enriquecido** + **portada propia** en GitHub Pages: estado por navegador, duración por escenario con historial y marca de lentitud, intermitentes, curados por self-healing.
- **CI en tres navegadores** (Chromium, Firefox, WebKit) + mobile, con smoke tests en cada PR y regresión completa en cada push.
- Calidad de código: ESLint, Prettier, TypeScript en modo chequeo (`checkJs`) y tests unitarios del propio framework, con pre-commit automático.

<details>
<summary><strong>Tabla de contenidos</strong></summary>

- [Requisitos](#requisitos)
- [Instalación](#instalación)
- [Patrón LAT: Locators, Actions, Tasks](#patrón-lat-locators-actions-tasks)
  - [Por qué los locators son funciones y no texto](#por-qué-los-locators-son-funciones-y-no-texto)
  - [Cómo escribir locators](#cómo-escribir-locators)
  - [Relación con POM y Screenplay](#relación-con-pom-y-screenplay)
- [Páginas del proyecto](#páginas-del-proyecto)
- [Estructura](#estructura)
- [Variables de entorno](#variables-de-entorno)
- [Correr los tests](#correr-los-tests)
  - [Smoke y regresión (`@smoke` / `@regression`)](#smoke-y-regresión-smoke--regression)
- [Pruebas mobile y responsive](#pruebas-mobile-y-responsive)
- [Self-healing de locators](#self-healing-de-locators)
- [Reporte Allure](#reporte-allure)
- [Tests de API](#tests-de-api)
- [Ambientes (`ENV`)](#ambientes-env)
- [Accesibilidad (axe-core)](#accesibilidad-axe-core)
- [Regresión visual](#regresión-visual)
- [Calidad de código](#calidad-de-código)
- [CI (GitHub Actions)](#ci-github-actions)
- [Contribución](#contribución)
- [Licencia](#licencia)

</details>

---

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

### Relación con POM y Screenplay

> **LAT toma lo mejor del Page Object Model y lo mejor de Screenplay:** la escala de Screenplay, con mucha menos burocracia; la facilidad de POM, pero más escalable.

No nace de cero. Es una arquitectura en capas **inspirada en** dos patrones conocidos: del Page Object Model toma la organización por página y su curva de entrada baja, y de [Screenplay](https://serenity-js.org/handbook/design/screenplay-pattern/) (y de las *Application Actions* de [Cypress](https://cypress.io/blog/stop-using-page-objects-and-start-using-app-actions)) toma la separación entre tareas y acciones. Lo propio es la combinación y el tamaño: tres capas con una sola responsabilidad cada una, sin actores ni clases por cada concepto.

| | Page Object Model | Screenplay | **LAT** |
|---|---|---|---|
| **Cómo se organiza** | Una clase por página que lo mezcla todo | Actores, habilidades, tareas y preguntas | Tres capas por página: Locators, Actions, Tasks |
| **Curva de entrada** | Baja | Alta | **Baja**: módulos de funciones |
| **Ceremonia** | Poca | Mucha | **Poca** |
| **Escala** | Se hincha: la clase de la página crece sin límite | Muy bien: piezas chicas y reutilizables | **Bien**: cada cambio toca una sola capa |
| **Reutilizar un flujo** | Difícil, los métodos están pegados a una página | Fácil | **Fácil**: las tasks se combinan |
| **Varios usuarios a la vez** | Se improvisa | Resuelto de fábrica | Se arma a mano |

**Por qué escala mejor que POM.** En POM, la clase de una página termina mezclando "dónde está el botón", "hacer click" y "completar la compra". En LAT esas tres cosas viven separadas: si cambia el HTML se toca solo el locator, y si cambia el flujo de negocio se toca solo la task. Por eso el [self-healing](#self-healing-de-locators) puede reescribir un locator sin tocar nada más, y por eso el flujo de compra reutiliza tasks de varias páginas.

**Por qué tiene menos burocracia que Screenplay.** No hay que definir actores, habilidades ni interfaces para empezar: una página nueva son tres archivos chicos y un archivo de steps.

**Qué se cede a cambio.** Screenplay modela actores, así que resuelve mejor los escenarios con varios usuarios al mismo tiempo (un comprador y un administrador) o un mismo actor usando UI y API. En LAT eso se puede armar, pero no viene incluido. Es una decisión de diseño: se prioriza lo simple para el caso más común.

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

---

## Variables de entorno

<details>
<summary>Ver las 16 variables (referencia; abrir solo cuando haga falta)</summary>

| Variable | Por defecto | Para qué sirve |
|---|---|---|
| `ENV` | sin definir | Ambiente de prueba (`qa`, `stage`...): elige la URL y los datos. Ver [Ambientes](#ambientes-env). Sin `ENV` todo funciona como antes. |
| `WEB_URL` | vacía | URL a la que navega `navigate()`. **Gana sobre la del ambiente.** Si no hay `WEB_URL` ni `ENV`, lanza un error explícito. |
| `API_URL` | `https://api.demoblaze.com` | Base de los tests de API (`@api`). |
| `WEB_USERNAME` / `WEB_PASSWORD` | placeholders | Credenciales de prueba para los tests que las usen. Los escenarios de API que las necesitan se **omiten** (no fallan) si faltan, como en CI. |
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
| `UPDATE_BASELINES` | desactivado | `true` crea o reescribe las imágenes de referencia de la [regresión visual](#regresión-visual) en vez de compararlas. |
| `VISUAL_MAX_DIFF_RATIO` | `0.01` | Fracción de píxeles que pueden diferir de la referencia (1% por defecto) antes de que `@visual` falle. |

Todas las variables se leen al ejecutar, así que funcionan tanto desde el entorno del proceso (`cross-env`, CI) como desde `.env`.

</details>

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
npm run test:api                # solo @api: tests de backend, sin abrir navegador
npm run test:tag -- "@smoke"    # solo escenarios con ese tag
npm run test:parallel           # 3 workers en paralelo (cada uno es un worker aparte)
npm run test:ci:parallel        # como CI, pero en paralelo (ver "Paralelo" más abajo)
npm run test:ci                 # como CI: reintenta 1 vez un escenario que falle
```

### Smoke y regresión (`@smoke` / `@regression`)

La mayoría de los escenarios lleva `@regression`: UI, API y accesibilidad. Los escenarios críticos llevan además `@smoke` (a nivel de escenario): hoy el catálogo básico, el flujo completo de compra y el listado de productos por API. Es el subconjunto que responde "¿está en pie lo esencial?" en segundos.

**`test:ci` filtra por `@regression`:** no corre literalmente todo lo que hay en `features/`, corre lo que está etiquetado como parte de la regresión. Hoy quedan afuera, a propósito:
- Los 2 escenarios `@visual`: las baselines son de esta máquina y no sirven en el runner de CI (ver [Regresión visual](#regresión-visual)).
- "Login con credenciales válidas" de `@api`: depende de una cuenta real creada en Demoblaze, que el framework no trae por defecto (ver [Tests de API](#tests-de-api)). Se puede correr igual con `npm run test:api`.

| Qué corre | Cuándo | Cómo |
|---|---|---|
| `@smoke` | en cada pull request hacia `main` (`on-Smoke.yml`) y a mano | `npm run test:smoke` |
| `@regression` | en cada push a `main` | `npm run test:ci` |

El workflow de smoke no recibe secrets y corre con el healing apagado, porque los pull requests desde forks no tienen acceso a ellos. No publica en Pages. Para sumar un escenario al smoke o a la regresión, ponele el tag correspondiente encima del `Scenario` (o del `Feature`, si aplica a todos sus escenarios); mantené el conjunto de smoke corto.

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

---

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

Con `HEALING_APPLY=true` el framework además **reescribe el locator roto** en `src/locators/<pagina>.locators.js` (solo locators sin parámetros) y le da formato con Prettier. La reescritura usa un archivo de lock, así que dos workers no se pisan al parchear el mismo archivo (el `cache.json` de healing, en cambio, no tiene lock: ver "Por qué CI no corre en paralelo"). Revisá el cambio con `git diff` antes de commitear. En CI se ignora: solo reporta.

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

## Tests de API

Los escenarios `@api` validan el backend de la tienda con el `request` de Playwright, **sin abrir un navegador**: son rápidos y sirven para detectar fallos de datos o de autenticación antes de llegar a la UI.

```gherkin
@api @epic:API @severity:normal
Feature: API - Backend de la tienda

  @regression
  Scenario: La ficha de un producto devuelve su título
    When Consulto por API el producto con id 1
    Then La ficha devuelta tiene el título "Samsung galaxy s6"
```

- **Cliente:** `support/api/client.js` (base configurable con `API_URL`). Cada llamada se adjunta al reporte Allure con método, ruta, status y duración.
- **Sin secretos en el reporte:** las contraseñas, los tokens y todo campo cuyo nombre sugiera un secreto se enmascaran antes de adjuntar o imprimir. También se enmascara la contraseña real en claro y en base64.
- **Credenciales:** los escenarios de login leen `WEB_USERNAME` y `WEB_PASSWORD`. Si faltan (por ejemplo en CI, donde no hay `.env`) se **omiten** con un aviso en lugar de fallar. Si están y la API las rechaza, el escenario falla: es una señal real.
- **"Login con credenciales válidas" no lleva `@regression`:** necesita una cuenta de verdad creada en Demoblaze (con `POST /signup`), que el framework no provee. Mientras tu `.env` no tenga una cuenta real, ese escenario queda afuera de `test:ci` y de CI, pero sigue corriendo con `npm run test:api`.
- **Una rareza de Demoblaze:** `POST /login` responde `200` siempre. El éxito es el texto `Auth_token: ...` y el error es `{"errorMessage": "..."}`, así que se valida el contenido y no el status.
- Un escenario de API puede llevar `@smoke` si es rápido y estable (hoy, el listado de productos).

## Ambientes (`ENV`)

Una variable elige contra qué ambiente se corre:

```bash
ENV=qa npm test
ENV=stage npm run test:headless
```

| Qué | Cómo se resuelve |
|---|---|
| **URL** | `WEB_URL` (entorno o `.env`) **gana**; si no está, la `baseUrl` de `data/environments/<ENV>.json`. Sin `ENV` ni `WEB_URL`, error explícito. |
| **Datos** | `data/<ENV>/<nombre>.json` si existe; si no, `data/<nombre>.json`. Así solo duplicás los datos que de verdad cambian entre ambientes. |

Cada ambiente es un JSON: `{ "descripcion": "...", "baseUrl": "https://..." }`. Para sumar uno, creá `data/environments/<nombre>.json`; un `ENV` desconocido falla con la lista de los disponibles. Hoy `qa` y `stage` son de ejemplo y apuntan al mismo Demoblaze, el único sitio disponible: reemplazá la `baseUrl` por la real. El nombre del ambiente y la URL efectiva quedan en el reporte Allure (sección Environment). `ENV` y los nombres de archivo se validan contra caracteres de ruta (`ENV=../x` se rechaza).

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

## Regresión visual

Los escenarios `@visual` comparan una captura de pantalla contra una imagen de referencia ("baseline") aprobada, para detectar cambios de diseño que un `expect` de texto no ve. `expect(page).toHaveScreenshot()` de `@playwright/test` solo funciona dentro de su propio runner, así que acá la comparación es propia, con [pixelmatch](https://github.com/mapbox/pixelmatch) y [pngjs](https://github.com/pngjs/pngjs) (`support/visual.js`).

```gherkin
@visual @epic:Visual @severity:minor
Scenario: La portada se ve igual que la referencia
  Given Dirigirse a demoblaze website
  Then La pantalla coincide con la referencia "home"
```

- **Sin baseline:** el escenario falla con un mensaje claro que indica correr `npm run test:visual:update`.
- **Generar o actualizar baselines:** `npm run test:visual:update` (`UPDATE_BASELINES=true`). Las imágenes quedan en `visual/baselines/<nombre>-<proyecto>.png` y **se versionan en git**: son la referencia del equipo, no un artefacto descartable.
- **`<proyecto>`** es el navegador o dispositivo más el viewport (ej. `chromium-1920x1080`): una baseline de un navegador no se usa para otro. Hoy solo hay baselines de chromium escritorio; para correr `@visual` en otro navegador o en mobile hace falta generar las suyas.
- **Umbral:** `VISUAL_MAX_DIFF_RATIO` (1% por defecto) tolera diferencias chicas de renderizado. Si el tamaño de la imagen no coincide con la baseline, falla directamente.
- **Estabilidad:** antes de capturar, se espera el contenido que carga por AJAX, que las imágenes terminen de cargar y una red "quieta" acotada (no un `networkidle` sin límite, que en Demoblaze no estabiliza). El carrusel de la home se enmascara, porque cambia solo.
- **En un fallo:** quedan `diff.png` y `actual.png` en `output/visual/<nombre>-<proyecto>/`, y los tres (baseline, actual, diff) se adjuntan al escenario en Allure.
- **No entra en la regresión de CI todavía:** `@visual` no lleva `@regression` a propósito, porque las baselines dependen del sistema operativo y la fuente que renderiza, y en el runner de GitHub Actions probablemente difieran de las generadas en local. Súmalo a CI cuando tengas baselines generadas ahí mismo.

---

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
- **Paralelo:** `test:parallel` reparte los escenarios entre 3 workers. `session.js` es seguro porque cada worker tiene su propio estado.
- **Por qué CI no corre en paralelo (todavía):** se midió con los 4 escenarios actuales. Con 3 workers el ahorro fue de unos 3 a 5 s sobre ~28 s (12 a 16 %), dentro del ruido de la máquina y de Demoblaze. Además mezclar corridas en serie y en paralelo ensucia la mediana del historial de performance (la marca "lento"), y con `HEALING=true` el `cache.json` de healing se comparte sin lock entre workers y `HEALING_MAX_CALLS` pasa a valer por worker. Conviene reconsiderarlo cuando la suite en serie pase de 2 a 3 minutos (unos 15 escenarios o más), dejando el historial medido en un solo modo y protegiendo la escritura del cache. `test:ci:parallel` queda disponible para probarlo.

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

Distribuido bajo la licencia [MIT](LICENSE): podés usar, copiar, modificar y distribuir el código, conservando el aviso de copyright.
