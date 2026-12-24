# Plan · Programación de producción

Actualizado el 24 de diciembre de 2026.

**Estado:** hay motor de cálculo con pruebas y un sistema web navegable con acceso, menú y siete pantallas. Los datos son inventados y los cambios se guardan solo en el navegador. Faltan la base de datos, la API y validar los requisitos.

## Ahora

| ID | Tarea | Responsable | Estado | Hecho cuando |
|---|---|---|---|---|
| [#55](https://github.com/marksato13/ninjadev-py-programacion-produccion/issues/55) | Validar los requisitos con la persona cliente | Mark | PENDIENTE | Hay una versión aprobada en la plataforma |

## Después

Bloqueado hasta aprobar los requisitos:

- [#5](https://github.com/marksato13/ninjadev-py-programacion-produccion/issues/5) · Modelo de datos y migraciones.
- [#71](https://github.com/marksato13/ninjadev-py-programacion-produccion/issues/71) a [#75](https://github.com/marksato13/ninjadev-py-programacion-produccion/issues/75) · API sobre el motor.
- [#61](https://github.com/marksato13/ninjadev-py-programacion-produccion/issues/61) a [#63](https://github.com/marksato13/ninjadev-py-programacion-produccion/issues/63) · Resto del motor.
- [#76](https://github.com/marksato13/ninjadev-py-programacion-produccion/issues/76) a [#81](https://github.com/marksato13/ninjadev-py-programacion-produccion/issues/81) · Conectar las pantallas a la API. Ya funcionan con datos inventados, en `frontend/`, con pruebas de extremo a extremo en `frontend/e2e/`.
- [#58](https://github.com/marksato13/ninjadev-py-programacion-produccion/issues/58) · Prueba de aceptación.

## Decisiones pendientes

- Persona cliente: aprobador, presupuesto y fecha ([#57](https://github.com/marksato13/ninjadev-py-programacion-produccion/issues/57)).
- Persona cliente: autorización escrita para usar sus archivos ([#56](https://github.com/marksato13/ninjadev-py-programacion-produccion/issues/56)).

## Hecho

- Motor de calendario, carga, programación y reparto, con pruebas en `backend/tests/motor/`.
- [#10](https://github.com/marksato13/ninjadev-py-programacion-produccion/issues/10) · Vista de la semana con datos inventados, en `frontend/` ([#93](https://github.com/marksato13/ninjadev-py-programacion-produccion/pull/93)).

## Dónde está el detalle

- Bloques y dependencias: [docs/03-plan.md](docs/03-plan.md). Cada tarea y sus criterios viven en su issue.
- Preguntas abiertas: [docs/02-preguntas.md](docs/02-preguntas.md).

## Cómo se mantiene

- Estados: `PENDIENTE`, `EN CURSO`, `BLOQUEADA` y `HECHA`. Una tarea bloqueada dice qué la bloquea.
- Un identificador no se reutiliza ni se renumera.
- Nada pasa a `HECHA` sin un enlace a su prueba o a su PR.
- El PR que cambia el estado de una tarea actualiza esta página.
