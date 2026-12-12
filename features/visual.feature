@visual @epic:Visual @severity:minor
Feature: Visual - Regresión visual de pantallas clave

    Como equipo de QA
    Quiero comparar capturas contra una referencia aprobada
    Para detectar cambios de diseño no intencionales

    Background:
        Given Dirigirse a demoblaze website

    Scenario: La portada se ve igual que la referencia
        Then La pantalla coincide con la referencia "home"

    Scenario: El detalle de un producto se ve igual que la referencia
        When Seleccionar producto Samsung galaxy s7
        Then La pantalla coincide con la referencia "producto-s7"
