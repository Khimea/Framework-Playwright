@regression @epic:Catalogo @severity:normal
Feature: Home - Catálogo de productos

    Como usuario de la tienda
    Quiero ver el catálogo en la página principal
    Para elegir un producto

    Background:
        Given Dirigirse a demoblaze website

    @smoke
    Scenario: El catálogo muestra productos
        Then Validar que el catálogo muestra Samsung galaxy s7
        * Validar que el catálogo muestra Sony xperia z5
