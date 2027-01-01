# Deuda técnica

Lo que funciona pero costará más cuanto más se deje. Revisado el 2027-01-01.

| # | Qué | Dónde | Por qué importa | Acción | Cuándo |
|---|---|---|---|---|---|
| 1 | El cliente del pedido es texto libre | `pedidos/models.py` | El mismo cliente escrito de dos formas son dos clientes | REFACTOR | P1 |
| 2 | El cumplimiento se calcula en la web y en el servidor | `frontend/lib/plan.ts`, `backend/app/motor/` | Pueden dar números distintos | REFACTOR | P1 |
| 3 | Los cambios de estado están repartidos en cada módulo | `advance` en `despacho` y `mantenimiento`, entre otros | Cada uno comprueba a su manera | REFACTOR | P1 |
| 4 | Las listas llegan enteras | Pedidos, clientes, cotizaciones, compras, despachos | Irá lento con años de datos | REFACTOR | P2 |
| 5 | El programa se lee entero en cada pantalla de producción | `planificacion/service.py`, `load` (complejidad 31) | Igual que la anterior. Hay que medir antes de tocarlo | VERIFY | P4 |
| 6 | El resumen de gerencia es una sola función | `gerencia/service.py`, `summary` (complejidad 32) | Añadir un indicador obliga a entenderla entera | REFACTOR | P5, con los tableros |
| 7 | Una sola hoja de estilos | `frontend/app/globals.css`, 762 líneas | Cuesta saber qué usa cada pantalla | REFACTOR | P3, con el rediseño |
| 8 | Pantalla de ajustes en un archivo | `settings.tsx`, 543 líneas | Son cinco pantallas juntas | REFACTOR | P3 |
| 9 | Un cerrojo para todas las escrituras | `nucleo.lock` | Evita errores, y limita cuántas personas guardan a la vez. Hay que medir | VERIFY | P4 |
| 10 | Imágenes base y acciones del CI fijadas por versión | `Dockerfile`, `ci.yml` | Una versión publicada puede cambiar | UPDATE | P6 |
| 11 | Registros de texto | Caddy, API | No se pueden filtrar por campo | IMPLEMENT | P2, con las alertas |
| 12 | Dos documentos con el número 05 | `docs/05-correo.md`, `docs/05-modelo-de-datos.md` | Confunde al citarlos | UPDATE | P6 |

## Revisado y conservado

- `frontend/arte/caras.mjs` e `iconos.mjs`: ninguna página los importa, pero generan las imágenes y los iconos. Se ejecutan a mano.
- `demo.seed` tiene complejidad 46: es una lista de datos de ejemplo, no lógica.
- Las rutas que no aparecen escritas en la web llevan un identificador dentro y se arman al llamarlas. Ninguna se quitó por eso.
