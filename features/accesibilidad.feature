@a11y @regression @epic:Accesibilidad @severity:minor
Feature: Accesibilidad de la home

    Como usuario con tecnologías de apoyo
    Quiero que la página principal cumpla WCAG 2 A y AA
    Para poder navegar la tienda sin barreras

    Scenario: La home no tiene violaciones de accesibilidad
        Given Dirigirse a demoblaze website
        # El catálogo carga de forma asíncrona: se espera antes de analizar, así el resultado es estable.
        And Validar que el catálogo muestra Samsung galaxy s6
        Then La página no tiene violaciones de accesibilidad
