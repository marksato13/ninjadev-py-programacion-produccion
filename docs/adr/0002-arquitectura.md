# ADR 0002: arquitectura y crecimiento

**Fecha:** 2026-12-01. **Estado:** propuesto; lo acepta Mark. Completa el [ADR 0001](0001-stack.md).

## Decisión

Un solo sistema dividido en módulos, con una base de datos por empresa. No se usan microservicios. El dibujo y la tabla son el objetivo; lo que ya existe está más abajo.

```mermaid
flowchart LR
  P["Supervisión y planificación<br/>navegador"] --> N["Next.js 16<br/>TypeScript"]
  N -->|REST, OpenAPI| A["FastAPI<br/>Python 3.12"]
  A --> M["Motor de programación<br/>funciones puras"]
  A --> D[("PostgreSQL 18")]
  A --> H["Hoja del día<br/>imprimible A4"]
  A -. "más adelante" .-> W["Proceso de tareas largas"]
  W -.-> D
  E["Desglose de actividades<br/>pegado desde Excel"] --> N
```

| Pieza | Se usa | Por qué esta |
|---|---|---|
| Pantallas | Next.js 16 con TypeScript | El calendario, el tablero y la programación del día piden mucha interacción; los tipos salen del contrato OpenAPI del servidor, así un cambio de datos rompe la compilación y no la planta |
| Servidor | FastAPI, Pydantic, SQLAlchemy 2, Alembic | El corazón del sistema es el motor de programación. El optimizador que se usará si el reparto se vuelve difícil (CP-SAT de OR-Tools) y la lectura de Excel son de primera en Python: motor y servidor quedan en un solo proceso, sin red entre el pedido y su programación |
| Base de datos | PostgreSQL 18 | Reprogramar cambia muchas filas a la vez y debe guardarse todo o nada. Con soporte hasta noviembre de 2030 |
| Motor | Funciones puras en `backend/app/motor/` | Se prueba sin base ni pantallas |
| Hoja del día | HTML con estilos de impresión | Provisional: producción no usa computadora |
| Despliegue | Docker Compose detrás de Caddy, en un servidor | Vale igual en la nube o en un equipo dentro de la planta |
| Cuentas | Usuario y contraseña propios, sesión en cookie `HttpOnly`, roles | Dos perfiles provisionales (supervisión y planificación); no depende de terceros |

### La robustez no la da el framework

El criterio no es lo que el equipo ya sabe, sino lo que este sistema necesita. Lo que lo hace robusto, y se exige con cualquier framework:

- Reglas en la base: claves foráneas, `CHECK` y transacciones para que una reprogramación se guarde entera o no se guarde.
- Contrato OpenAPI del que salen los tipos del frontend.
- Motor con pruebas propias, sin base ni pantallas.
- Migraciones versionadas, respaldo probado y registro de cambios.

### Si se queda y si crece

- **Si se queda en Producción:** un solo sistema por módulos es lo correcto para 20 a 45 O.P.P. abiertas; no hay nada que separar.
- **Si se suman áreas:** cada una entra como módulo con su dueño de datos (ver abajo). La regla que lo hace posible es que un módulo no lee las tablas de otro: le pide o reacciona a un evento.
- **Si un módulo necesita escalar solo:** el primero en salir es el motor, que ya es funciones puras: pasa a un proceso de tareas aparte con la misma entrada. Después sale un área cuando tenga equipo, ritmo de despliegue o carga propios. Como los módulos ya no comparten tablas, separar es mover código, no reescribirlo.

## Qué existe y qué no

| Existe, con pruebas | Falta |
|---|---|
| Motor con una sola entrada (`plan.py` y `reprogramar.py`), modelo de datos, cuentas, API y contrato OpenAPI | La base conectada en el servidor, y PostgreSQL 18 en él |
| Pantallas conectadas a la API, con pruebas de extremo a extremo | HTTPS en el servidor: sin él la cookie de sesión no viaja |
| Respaldo y restauración probados en el CI | Llevar las copias a otro sitio |
| Prueba que impide a un módulo importar los modelos de otro | |
| Pruebas en PostgreSQL 16 y 18 | |

La API programa por **una sola entrada**: recibe un `Plan` y una petición, y devuelve el resultado, sin base ni reloj. Está en `motor/plan.py` y `motor/reprogramar.py`. Las primeras funciones (calendario, carga, programación y reparto) no encajaban entre sí y la API no las llama; conservan sus pruebas y se retiran o se aprovechan en los issues #61 a #63. Un optimizador futuro sustituye esa entrada y debe pasar las mismas pruebas.

## Cómo se suman áreas

Hay dos casos distintos:

1. **Un área que produce** (pintura, ensamble, otra). Es una fila en la tabla de áreas, con su gente, si comparte el horario y las reglas vigentes. Un horario propio o el solape por lotes sí se programan, y dependen de las preguntas 2, 3 y 5.
2. **Un área de la empresa** (almacén, compras, calidad, mantenimiento, costos). Es un módulo nuevo.

Cada módulo tiene su carpeta en `backend/app/modules/<nombre>/`, sus tablas, sus rutas y sus permisos. Reglas:

- Un módulo no lee ni escribe las tablas de otro. Le pide el dato a su servicio.
- Todos comparten un núcleo pequeño: personas, áreas, producto y registro de cambios.
- Cada dato compartido tiene un solo dueño:

| Dato | Dueño | Quién más lo usa |
|---|---|---|
| O.P.P. y su estado (RN-08) | Pedidos | Planificación, avance y almacén piden el cambio a su servicio |
| Catálogo de actividades (RF-15) | Planificación | Horas y avance guardan el mismo identificador |
| Entregas parciales (RF-14) | Almacén | Pedidos consulta el total entregado |

- Si dos módulos deben cambiar juntos, uno llama al servicio del otro **en la misma transacción**. Caso que lo prueba: una O.P.P. culminada de 10 con parciales de 6 y 4; al guardar la última, queda «entregada» o no se guarda ninguna de las dos cosas
- Los avisos que pueden esperar (informes, notificaciones) van como evento en una tabla, escrito en la misma transacción.
- `backend/tests/test_modulos.py` impide que un módulo importe los modelos de otro.
- Las escrituras hacen cola con un cerrojo de PostgreSQL. Con dos cuentas y decenas de O.P.P. es lo más simple que evita que dos personas se pisen. Las lecturas del programa comparten ese cerrojo, así nadie ve un cambio a medias.
- Las pantallas no usan TanStack Query, que estaba previsto: hay una sola lectura (`GET /plan`) y cada escritura devuelve el programa nuevo. Basta un archivo, `frontend/components/store.ts`. Se reconsidera si aparecen varias lecturas independientes.

Orden propuesto, por dependencia: pedidos y planificación, avance, almacén y entregas, horas reales, costos. Compras, calidad y mantenimiento, cuando se pidan. Nada de esto amplía el alcance del borrador, que falta aprobar. El [ADR 0003](0003-areas-y-web-publica.md) lo desarrolla con datos inventados. Costos, conexión con el ERP y registro desde el teléfono siguen fuera (FA-01 a FA-03) y se acuerdan aparte.

## Una base por empresa

Este sistema nace para una empresa. Si otra lo contrata, se le levanta su propia copia con su propia base. Reduce el riesgo de mezclar datos, pero no lo elimina. Antes de la segunda empresa es obligatorio:

- Servidor de base de datos o clúster propio por empresa, con su usuario y clave.
- Comprobar al instalar que la copia apunta a su base y no a otra.
- Restaurar el respaldo de una sola empresa, probado.

Se revisa la decisión según el tiempo real de actualizar y restaurar cada copia.

## Cuándo se agrega cada cosa

Primero se mide qué parte es lenta (cálculo, lectura o escritura) con una carga parecida a la real; después se escala esa parte. Las cifras son propuestas.

| Señal medida | Se evalúa |
|---|---|
| El cálculo pasa de 5 s, o planes hechos a mano cumplen fechas que el reparto no logra | OR-Tools CP-SAT detrás de la entrada del motor, con límite de tiempo y el reparto actual como respaldo |
| La lectura o la escritura es lo lento | Índices y consultas, antes que otra cosa |
| Una tarea dura más de 10 s | Un proceso aparte que lee trabajos de PostgreSQL |
| Fotos o planos por O.P.P. | Almacenamiento compatible con S3; en la base, la referencia |
| El tablero debe cambiar al instante en varias pantallas | Eventos enviados por el servidor (SSE) |
| La base se satura o exige alta disponibilidad | Base gestionada |
| El servidor de la API se satura | Otra copia de la API |
| Un módulo necesita publicarse por su cuenta | Separar ese módulo |

Solo con acuerdo aparte: registro desde el teléfono e integración con el ERP, en un módulo propio, si el ERP puede exportar (pregunta 8).

Se estiman unas 30 O.P.P. nuevas por semana. Es volumen provisional, no una medición de carga: el tamaño del servidor se confirma con pruebas.

## Alternativas descartadas

| Opción | Por qué no |
|---|---|
| Microservicios desde el inicio | Con este volumen solo suman red, varios despliegues y datos repartidos entre servicios. El camino a separarlos está arriba |
| Solo Next.js, sin FastAPI | El motor quedaría en otro lenguaje o en un segundo servicio igualmente |
| NestJS (Node.js) | Es tan robusto como FastAPI: módulos, inyección de dependencias, validación. Pero OR-Tools no tiene versión oficial para Node.js (sí para C++, Python, Java y .NET): el motor tendría que ir en un segundo servicio en Python desde el primer día, con dos despliegues y una llamada de red en cada reprogramación |
| Spring Boot o .NET | Muy robustos y con OR-Tools oficial. Para este volumen piden más código y memoria sin ganar nada medible. Se reconsideran si el cliente exige esa plataforma |
| Django | Su administración no la usa supervisión; FastAPI da el contrato OpenAPI tipado que consume el frontend |
| MongoDB | Los datos son relaciones: pedido, línea, actividad, dependencia |
| Odoo u otro ERP | El cliente ya tiene ERP; sustituirlo no está pedido. Comparar antes de cotizar, como dice el ADR 0001 |
| Kubernetes y Redis desde el inicio | Nada medido los pide |

## Qué la cambiaría

Trabajar siempre sin internet, que el ERP ya programe, o tener que cumplir una norma que exija otra cosa.

## Pendiente

- Mark acepta este documento.
- `docker-compose.yml` pasa de PostgreSQL 16 a 18 al crear el modelo de datos. Antes se mira cada volumen existente: si tiene datos, se migra; no se borra.
- Llevar las copias fuera del servidor antes de cargar datos reales. El respaldo diario está activado desde el 2026-12-25.
- Dónde se despliega y quién lo paga: sin decidir.
