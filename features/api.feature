@api @epic:API @severity:normal
Feature: API - Backend de la tienda

    Como equipo de QA
    Quiero validar el backend de la tienda sin abrir el navegador
    Para detectar fallos de datos o de autenticación antes de llegar a la UI

    @regression @smoke
    Scenario: El listado de productos devuelve el catálogo
        When Consulto el listado de productos por API
        Then La API responde con productos que tienen id, título y precio

    @regression
    Scenario: La ficha de un producto devuelve su título
        When Consulto por API el producto con id 1
        Then La ficha devuelta tiene el título "Samsung galaxy s6"

    # Sin @regression: depende de una cuenta real creada en Demoblaze (WEB_USERNAME/WEB_PASSWORD
    # del .env). No corre en CI ni en "npm run test:ci" hasta que tengas una cuenta propia; se
    # ejecuta igual con "npm run test:api". Ver "Tests de API" en el README.
    Scenario: Login con credenciales válidas devuelve un token
        When Inicio sesión por API con las credenciales del entorno
        Then La API devuelve un token de sesión

    @regression
    Scenario: Login con contraseña incorrecta devuelve el error esperado
        When Inicio sesión por API con una contraseña incorrecta
        Then La API responde el error "Wrong password."

    @regression
    Scenario: Login de un usuario inexistente devuelve el error esperado
        When Inicio sesión por API con un usuario inexistente
        Then La API responde el error "User does not exist."
