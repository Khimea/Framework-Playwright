@regression @epic:Producto @severity:critical
Feature: Producto - Detalle y alta en el carro

    Como usuario de la tienda
    Quiero agregar un producto al carro desde su detalle
    Para comprarlo después

    Background:
        Given Dirigirse a demoblaze website

    @smoke
    Scenario: Agregar un producto muestra la confirmación
        When Seleccionar producto Samsung galaxy s7
        * Añadir producto al carro
        Then Validar confirmación de producto agregado
