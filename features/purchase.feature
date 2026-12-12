@regression @epic:Compras @severity:blocker
Feature: Compra - Flujo completo de compra

    Como usuario de la tienda
    Quiero comprar productos desde el carrito
    Para validar el flujo de compra de punta a punta

    Background:
        Given Dirigirse a demoblaze website

    @smoke
    Scenario: Comprar dos productos
        When Seleccionar producto Samsung galaxy s7
        * Añadir producto al carro
        * Volver al Home
        * Seleccionar producto Sony xperia z5
        * Añadir producto al carro
        * Volver al Cart
        * Crear orden de compra
        * Completar formulario compra con el json: dataOrder
        * Comprar orden
        Then Compra exitosa
