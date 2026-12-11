# Framework-Playwright

Framework de automatización web en JavaScript (CommonJS) con **Playwright**, **Cucumber** (Gherkin) y **Allure**. Los tests de ejemplo corren contra [Demoblaze](https://www.demoblaze.com).

## Qué incluye

- Playwright para manejar el navegador (Chromium, Firefox, WebKit y emulación mobile).
- Escenarios en Gherkin con Cucumber.
- Patrón **LAT** (Locators, Actions, Tasks), organizado por página.
- Reporte Allure con captura del paso fallido, screenshots, video y traza.
- Alias de módulos y `jsconfig.json` para el autocompletado del editor.
- ESLint y Prettier.
- Workflows de GitHub Actions: push, ejecución manual, todos los navegadores y mobile.

## Requisitos

| Qué | Detalle |
|---|---|
| Node.js | 20 o superior |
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

El código se organiza **por página**, no por flujo. Todos los archivos de una página comparten nombre (`demoblaze.*`, `login.*`, `checkout.*`) y se reparten en tres capas, más los steps que las conectan al Gherkin.

```
Feature (Gherkin)  ->  Steps  ->  Task  ->  Actions  ->  Locators  ->  Página
   qué se prueba       pegamento  orquesta   interactúa   dónde está
                                  y valida   con la UI    cada elemento
```

| Capa | Archivo | Responsabilidad | Reglas |
|---|---|---|---|
| **L**ocators | `src/locators/<pagina>.locators.js` | Dice **dónde** está cada elemento. | Solo selectores. Cada locator es una función `() => global.page.locator(...)`. Sin lógica. |
| **A**ctions | `src/actions/<pagina>.actions.js` | Dice **cómo** se interactúa con la UI (click, fill, navegar). | Usa locators. **Sin `expect`**. Un método, una interacción. |
| **T**asks | `src/tasks/<pagina>.task.js` | Combina actions en flujos y **valida** el resultado. | Extiende la clase de actions de la misma página. Acá viven los `expect`. Se exporta como instancia. |
| Steps | `src/steps/<pagina>.Steps.js` | Conecta el texto Gherkin con un task. | Sin selectores ni lógica; solo llama al task. |

Ejemplo mínimo (login):

```js
// src/locators/login.locators.js
const locators = {
    usernameInput: () => global.page.locator('#username'),
    loginButton: () => global.page.getByRole('button', { name: 'Login' }),
    welcome: () => global.page.getByText('Bienvenido'),
};
module.exports = { locators };

// src/actions/login.actions.js
require('module-alias/register');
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
cardProduct: () => global.page.locator('.card-title'),
```

y no como un texto (`cardProduct: '.card-title'`) ni como una variable ya resuelta (`cardProduct = global.page.locator('.card-title')`). El motivo es de **correctitud**, no de velocidad:

- **`global.page` no existe cuando se carga el archivo.** El hook `Before` crea una página nueva por escenario. Un locator resuelto al importar el módulo fallaría o quedaría atado a la página de un escenario anterior.
- **La función se evalúa al usarla**, con la página activa en ese momento. Si una acción abre un popup y el hook reasigna `global.page`, el locator siguiente ya apunta a la página correcta.
- **Permite locators con parámetros**, por ejemplo `row: (name) => global.page.locator('tr', { hasText: name })`.
- **Permite usar `getByRole`, `getByText`, `filter`**, que no se pueden guardar como un simple texto.

Con un texto también se podría trabajar, pero habría que escribir `global.page.locator(elements.cardProduct)` en cada uso y se perderían las dos últimas ventajas.

**No es una optimización de rendimiento.** Crear un Locator en Playwright solo describe cómo buscar el elemento y no toca el DOM; la búsqueda real ocurre al hacer `.click()`, `.fill()` o `expect(...)`, y cuesta lo mismo con una función que con una variable. Además el Locator se vuelve a resolver en cada acción, así que sigue funcionando si el DOM se re-renderiza.

**Para agregar una página nueva:** creá los cuatro archivos con el mismo nombre (`<pagina>.locators.js`, `.actions.js`, `.task.js`, `.Steps.js`) y `features/<pagina>.feature`. `cucumber.json` los carga solos por glob, sin registrar nada.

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
  TestHooks.js        hooks: abre y cierra el navegador, inyecta global.page, adjunta evidencia
  browser.Config.js   lanza el navegador y arma el contexto según las variables de entorno
  utils.js            screenshots, videos, trazas
cucumber.json         carga automática de support, steps, locators, actions y tasks; reporter Allure
playwright.config.js  solo se usa para tomar dispositivos/viewports por nombre de proyecto
```

Alias de módulos (definidos en `package.json` y `jsconfig.json`; este último da el autocompletado y la navegación en el editor): `@locators`, `@actions`, `@tasks`, `@steps`, `@utils`, `@data`.

`global.page` lo inyecta `TestHooks.js` antes de cada escenario: no se inicializa en ningún archivo de página. Si una acción abre un popup, el hook pasa `global.page` al popup.

## Variables de entorno

| Variable | Por defecto | Para qué sirve |
|---|---|---|
| `WEB_URL` | vacía | URL a la que navega `navigate()`. Si falta, lanza un error explícito. |
| `WEB_USERNAME` / `WEB_PASSWORD` | placeholders | Credenciales de prueba para los tests que las usen. |
| `HEADLESS` | ventana visible | `true` corre sin ventana. |
| `BROWSER_TYPE` | `chromium` | `chromium`, `firefox` o `webkit`. |
| `MOBILE` | sin definir | `true` emula un dispositivo (ver `DEVICE`). |
| `DEVICE` | `chromium` | Proyecto de `playwright.config.js`: `chromium`, `firefox`, `webkit`, `MobileChrome`, `MobileSafari`. Solo con `MOBILE=true`. |
| `VIDEO` | desactivado | `true` graba un video por escenario en `output/videos/`. |
| `SCREENSHOT` | desactivado | `true` guarda captura al final de cada escenario. En un fallo se guarda siempre. |
| `TRACE` | desactivado | `true` activa trazas de Playwright; se guardan solo si el escenario falla. |
| `BLOCK_ADS` | desactivado | `true` aborta requests a redes de publicidad conocidas. |
| `IGNORE_HTTPS_ERRORS` | `false` | `true` acepta certificados inválidos. Solo para ambientes de prueba con certificado propio. |

`HEADLESS`, `VIDEO`, `SCREENSHOT`, `TRACE`, `BLOCK_ADS`, `IGNORE_HTTPS_ERRORS`, `BROWSER_TYPE`, `DEVICE` y `MOBILE` se leen al cargar los módulos, antes que `dotenv`. Pasalas por el entorno del proceso (como hacen los scripts con `cross-env`); `WEB_URL` y similares sí funcionan desde `.env`.

## Correr los tests

```bash
npm test                        # todos los features; deja output/report.json
npm run test:debug              # igual, con progreso en consola
npm run test:local              # ventana visible, video y screenshots; genera el reporte
npm run test:headless           # sin ventana, video y screenshots; genera el reporte
npm run test:mobile             # MobileChrome (Pixel 5), headless; genera el reporte
npm run test:tag -- "@smoke"    # solo escenarios con ese tag
```

## Reporte Allure

Cada corrida escribe los datos crudos en `output/allure-results/`. Para convertirlos en HTML:

```bash
npm run generate-report               # genera output/allure-report
npx allure open output/allure-report  # lo sirve en un servidor local
```

`test:local`, `test:headless` y `test:mobile` ya encadenan `generate-report`. `npm test` solo deja los datos crudos.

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

## Calidad de código

```bash
npm run lint          # ESLint
npm run lint:fix
npm run format        # Prettier
npm run format:check
```

## CI (GitHub Actions)

| Workflow | Cuándo | Qué hace |
|---|---|---|
| `on-Push.yml` | push a `main` | Corre en chromium, firefox y webkit; sube reporte Allure, capturas y videos. |
| `on-Dispatch.yml` | manual | Elegís dispositivo, video y capturas. |
| `on-Dispatch_AllBrowsers.yml` | manual | Todos los navegadores. |
| `on-Dispatch_Mobile.yml` | manual | MobileChrome / MobileSafari. |

## Contribución

1. Hacé un fork y creá una rama: `git checkout -b feature/nueva-caracteristica`.
2. Seguí el patrón LAT y corré `npm run lint` antes de subir.
3. Abrí un pull request.

## Licencia

[MIT](https://opensource.org/licenses/MIT)
