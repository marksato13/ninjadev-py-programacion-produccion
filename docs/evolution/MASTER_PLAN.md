# Plan maestro de evolución

Encargo del 1 de enero de 2027: llevar el sistema a un producto industrial completo, configurable y demostrable. Este archivo ordena el trabajo; el estado de cada pieza está en [PROGRESS.md](PROGRESS.md). El plan del proyecto con la persona cliente sigue en [PLAN.md](../../PLAN.md).

## Reglas

- Se trabaja en ramas y se fusiona a `develop` con el CI en verde. `main` publica en el servidor: no se toca sin autorización expresa.
- Se conserva lo que funciona: monolito modular, FastAPI, Next.js, PostgreSQL y el motor determinista.
- Lo que la persona cliente no ha decidido queda configurable y anotado como provisional en [02-preguntas.md](../02-preguntas.md).
- Solo datos inventados. Ninguna integración envía nada real durante las pruebas.

## Orden

| Prioridad | Contenido |
|---|---|
| P0 | Datos, seguridad crítica, respaldos, migraciones y vuelta atrás |
| P1 | Estados del pedido y de la O.P.P., cambio de cantidades, cierre, integridad y permisos |
| P2 | Completar módulos: ventas, almacén con lista de materiales, compras, planta, calidad, despacho, mantenimiento, correo |
| P3 | Rediseño de las pantallas |
| P4 | Datos de demostración a escala, pruebas y rendimiento |
| P5 | Costos, simulación de escenarios, tableros, asistente |
| P6 | Configuración inicial, manuales, documentación y validación final |

Cada bloque termina con: servidor, pantalla, permisos, errores, pruebas y documentación. Lo que no llega a eso no se anota como hecho.
