# Plan · Programación de producción

Actualizado el 1 de enero de 2027.

**Estado:** el sistema funciona completo con datos inventados: base de datos, API, cuentas, registro de cambios, web pública y pantallas para diez cargos. No está listo para datos reales: faltan la validación de requisitos, la autorización y las copias fuera del servidor.

## Ahora

| ID | Tarea | Responsable | Estado | Hecho cuando |
|---|---|---|---|---|
| [#55](https://github.com/marksato13/ninjadev-py-programacion-produccion/issues/55) | Validar los requisitos con la persona cliente | Mark | PENDIENTE | Hay una versión aprobada en la plataforma |

Mark decidió el 24 de diciembre de 2026 construir la base y la lógica sin esperar a [#55](https://github.com/marksato13/ninjadev-py-programacion-produccion/issues/55). Lo que la persona cliente no ha respondido quedó como dato que se cambia: la lista está en [docs/04-analisis-y-diseno.md](docs/04-analisis-y-diseno.md#lo-que-falta-confirmar). Si una respuesta cambia una regla, ese trabajo se rehace.

Ampliación a todas las áreas, con datos inventados y sin validar por la persona cliente ([ADR 0003](docs/adr/0003-areas-y-web-publica.md)):

| Paso | Contenido | Estado |
|---|---|---|
| 1 | Cargos, permisos y sistema interno en `/sistema` | HECHA ([#121](https://github.com/marksato13/ninjadev-py-programacion-produccion/pull/121)) |
| 2 | Marca ficticia, web pública y solicitudes a Ventas | HECHA ([#122](https://github.com/marksato13/ninjadev-py-programacion-produccion/pull/122)) |
| 3 | Ventas: clientes, cotizaciones y paso a pedido | HECHA ([#123](https://github.com/marksato13/ninjadev-py-programacion-produccion/pull/123)) |
| 4 | Almacén y Compras | HECHA ([#124](https://github.com/marksato13/ninjadev-py-programacion-produccion/pull/124)) |
| 5 | Calidad, Despacho e instalación | HECHA ([#125](https://github.com/marksato13/ninjadev-py-programacion-produccion/pull/125)) |
| 6 | Mantenimiento y Gerencia | HECHA ([#126](https://github.com/marksato13/ninjadev-py-programacion-produccion/pull/126)) |
| 7 | Limpieza y prueba del flujo completo | HECHA ([#127](https://github.com/marksato13/ninjadev-py-programacion-produccion/pull/127)). Publicado en `main` con [#128](https://github.com/marksato13/ninjadev-py-programacion-produccion/pull/128) |

Lo crítico que encontró la auditoría del 1 de enero de 2027:

| Tarea | Estado |
|---|---|
| Volver atrás también con la base migrada, con copia antes de migrar | HECHA ([#138](https://github.com/marksato13/ninjadev-py-programacion-produccion/pull/138)) |
| Formulario público que nadie pueda cerrar a los demás, y mapa de la API fuera de internet | HECHA ([#138](https://github.com/marksato13/ninjadev-py-programacion-produccion/pull/138)) |
| Anular un pedido | HECHA ([#139](https://github.com/marksato13/ninjadev-py-programacion-produccion/pull/139)) |
| Copias fuera del servidor | BLOQUEADA: falta decidir a dónde |
| Cambiar cantidad o desglose de un pedido empezado | BLOQUEADA: pregunta 24 |

La evolución a producto completo, por prioridades, está en [docs/evolution](docs/evolution/MASTER_PLAN.md).

## Después

- [#61](https://github.com/marksato13/ninjadev-py-programacion-produccion/issues/61) a [#63](https://github.com/marksato13/ninjadev-py-programacion-produccion/issues/63) · Resto del motor: solape por lotes y secado, cuando se respondan las preguntas 3 y 17.
- [#58](https://github.com/marksato13/ninjadev-py-programacion-produccion/issues/58) · Prueba de aceptación.

## Decisiones pendientes

- Persona cliente: aprobador, presupuesto y fecha ([#57](https://github.com/marksato13/ninjadev-py-programacion-produccion/issues/57)).
- Mark: pasar de PostgreSQL 16 a 18 y decidir a dónde se llevan las copias antes de cargar datos reales. El código está probado en las dos versiones.
- Persona cliente: autorización escrita para usar sus archivos ([#56](https://github.com/marksato13/ninjadev-py-programacion-produccion/issues/56)).

## Hecho

- Motor de programación, reprogramación e indicadores, con pruebas en `backend/tests/motor/`.
- [#10](https://github.com/marksato13/ninjadev-py-programacion-produccion/issues/10) · Vista de la semana con datos inventados, en `frontend/` ([#93](https://github.com/marksato13/ninjadev-py-programacion-produccion/pull/93)).
- [#5](https://github.com/marksato13/ninjadev-py-programacion-produccion/issues/5) y [#71](https://github.com/marksato13/ninjadev-py-programacion-produccion/issues/71) a [#75](https://github.com/marksato13/ninjadev-py-programacion-produccion/issues/75) · Modelo de datos, migraciones y API, en `backend/`, con pruebas contra PostgreSQL 16 y 18.
- [#76](https://github.com/marksato13/ninjadev-py-programacion-produccion/issues/76) a [#81](https://github.com/marksato13/ninjadev-py-programacion-produccion/issues/81) · Pantallas conectadas a la API, con pruebas de extremo a extremo contra la base, en `frontend/`. La interfaz se adapta a teléfono, tablet y escritorio; las decisiones están en `frontend/DESIGN.md`.
- RNF-02 · Respaldo y restauración, en `infra/`, comprobados por el CI.

## Dónde está el detalle

- Casos de uso, permisos, estados y trazabilidad: [docs/04-analisis-y-diseno.md](docs/04-analisis-y-diseno.md). Tablas: [docs/05-modelo-de-datos.md](docs/05-modelo-de-datos.md).
- Bloques y dependencias: [docs/03-plan.md](docs/03-plan.md). Cada tarea y sus criterios viven en su issue.
- Preguntas abiertas: [docs/02-preguntas.md](docs/02-preguntas.md).

## Cómo se mantiene

- Estados: `PENDIENTE`, `EN CURSO`, `BLOQUEADA` y `HECHA`. Una tarea bloqueada dice qué la bloquea.
- Un identificador no se reutiliza ni se renumera.
- Nada pasa a `HECHA` sin un enlace a su prueba o a su PR.
- El PR que cambia el estado de una tarea actualiza esta página.
