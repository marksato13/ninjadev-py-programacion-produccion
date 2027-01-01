# Modelo de datos

PostgreSQL. La definición que manda es la migración, en `backend/alembic/versions/`; una prueba comprueba que coincide con los modelos. El porqué de cada proceso está en [04-analisis-y-diseno.md](04-analisis-y-diseno.md).

## Pedidos y programa

```mermaid
erDiagram
  customer_orders ||--|{ order_lines : "tiene"
  product_families ||--o{ order_lines : "clasifica"
  order_lines ||--|{ activities : "se desglosa en"
  activity_types ||--o{ activities : "define"
  areas ||--o{ activity_types : "agrupa"
  activities ||--|{ blocks : "se programa en"
  activities ||--o{ baseline_blocks : "plan original"
  order_lines ||--o{ deliveries : "se entrega en"
  order_lines ||--o{ reschedules : "se reprograma"
  blocks ||--o| progress : "avanza"
  blocks ||--o{ waits : "se detiene"
  wait_reasons ||--o{ waits : "explica"
  customer_orders {
    int id PK
    text number UK
    text priority "normal, alta"
    date commercial_date
    date planned_date
    date cancelled_on "vacío si sigue vivo"
    text cancel_reason
  }
  order_lines {
    int id PK
    int order_id FK
    text code UK "O.P.P."
    int quantity
    text status "RN-08"
  }
  activities {
    int id PK
    int line_id FK
    int type_id FK
    int position "orden, RN-03"
    text kind "por_unidad, por_lote"
    numeric minutes "de una persona"
    int units "si no son todas"
  }
  blocks {
    int id PK
    int activity_id FK
    date day
    int minutes
    int people
    int slot_start "si ya se trabajó"
  }
  baseline_blocks {
    int id PK
    int activity_id FK
    date day
    int minutes
  }
  progress {
    int block_id FK, UK
    int pct
    numeric actual_minutes
  }
  waits {
    int block_id FK
    int reason_id FK
    timestamptz opened_at
    timestamptz closed_at
    int lost_minutes
  }
  deliveries {
    int line_id FK
    date delivered_on
    int quantity
  }
  reschedules {
    int change_id FK, UK
    int line_id FK
    text mode
    date starts_on
    text reason
  }
```

## Capacidad, cuentas y registro

```mermaid
erDiagram
  areas ||--o{ area_staffing : "plantilla desde"
  areas ||--o{ attendance : "presentes"
  areas ||--o{ overtime : "horas extra"
  areas ||--o{ family_steps : "es paso de"
  product_families ||--|{ family_steps : "ruta"
  work_schedules ||--|{ work_periods : "tramos"
  roles ||--o{ users : "tiene"
  roles ||--o{ role_permissions : "permite"
  users ||--o{ sessions : "abre"
  users ||--o{ recovery_codes : "guarda"
  users ||--o| password_links : "recupera con"
  users ||--o{ changes : "hace"
  changes ||--o{ change_rows : "modifica"
  area_staffing {
    int area_id FK
    date valid_from
    int people
  }
  attendance {
    int area_id FK
    date day
    int people
  }
  overtime {
    int area_id FK
    date day
    int minutes
  }
  work_schedules {
    date valid_from UK
  }
  work_periods {
    int weekday
    time starts
    time ends
  }
  holidays {
    date day UK
  }
  settings {
    text key UK
    jsonb value
    int question "pregunta abierta"
  }
  sessions {
    text token_hash UK
    timestamptz expires_at
  }
  changes {
    int id PK "versión del programa"
    text kind
    text summary
    int undoes FK
  }
  change_rows {
    int change_id FK
    text table_name
    jsonb old
    jsonb new
  }
```

## Web pública y solicitudes

| Tabla | Qué guarda |
|---|---|
| `web_categories` | Las seis categorías de productos y su orden |
| `web_products` | Producto, categoría, dibujo, textos, usos y si está publicado |
| `web_articles` | Artículos del blog. Sin fecha es un borrador; con fecha futura sale ese día |
| `sales_requests` | Lo que llega por el formulario de contacto, su estado y el motivo si se descarta |

`sales_requests` tiene datos personales: el registro de cambios anota que cambió su estado, nunca el nombre ni el contenido.

## Ventas

| Tabla | Guarda |
|---|---|
| `customers`, `contacts` | A quién se vende y con quién se habla. Tampoco se anotan fila a fila, por ser datos personales |
| `quotes`, `quote_lines` | Cotización con su impuesto del día, vigencia, estado y precios |

Una cotización aceptada aparece en Registro de pedido, sin precios. Al guardar el pedido queda unida a él (`order_id`) en el mismo cambio: si se deshace el pedido, vuelve a esperar. Un número de cotización que no esté en la base se acepta como texto, porque puede venir de otro sistema.

## Almacén y Compras

| Tabla | Guarda |
|---|---|
| `materials` | Material, unidad, lugar y mínimo. La existencia no se guarda: es la suma de sus movimientos |
| `stock_moves` | Entradas, salidas y conteos, con signo. No se corrigen ni se borran: un error se arregla con un conteo |
| `reservations` | Cuánto necesita una O.P.P. de un material y cuánto se le entregó |
| `suppliers` | Proveedores. No se anotan fila a fila, por llevar datos de una persona |
| `purchase_requests` | Lo que un área pide y en qué línea de compra terminó |
| `purchase_orders`, `purchase_lines`, `receipts` | La orden, sus líneas y lo que fue llegando |

Lo que falta pedir es lo reservado más el mínimo, menos lo que hay y lo que viene en camino. Una reserva puede pasar de lo que hay: esa diferencia es lo que se pide a Compras. Recibir una orden mete el material en almacén en el mismo cambio.

## Calidad, despacho e instalación

| Tabla | Guarda |
|---|---|
| `check_items` | Qué se revisa, en todos los productos o en una familia |
| `inspections`, `inspection_results` | Unidades revisadas y aprobadas de una O.P.P., con el texto de cada punto como estaba ese día |
| `nonconformities` | Unidades que no pasaron y qué se hizo: reparar y descartar las devuelve a revisión, aceptar las aprueba |
| `dispatches`, `dispatch_lines` | Cada salida hacia un cliente, de un solo pedido |
| `crews`, `installations` | Cuadrillas y trabajos en obra. Un despacho tiene como mucho una instalación sin anular |

Puede salir lo que aprobó Calidad y ya está en almacén (RF-14), menos lo que llevan los despachos sin anular. Se comprueba al programar y otra vez al salir. Una cuadrilla no tiene dos instalaciones en los mismos días. `dispatches`, `crews` e `installations` no se anotan fila a fila, por llevar datos de una persona.

## Mantenimiento y Gerencia

| Tabla | Guarda |
|---|---|
| `machines` | Máquinas, su área y cada cuántos días les toca preventivo, contado desde el último |
| `maintenance_orders` | Fallas y preventivos: qué pasa, si la máquina queda parada y qué se hizo |

Una máquina está parada si tiene abierta una orden que la para: no se guarda aparte. Que esté parada no cambia el programa de producción. Gerencia no tiene tablas: sus indicadores se calculan al consultarlos con las cuentas de cada área.

## Decisiones

| Decisión | Por qué |
|---|---|
| Se guardan los minutos y su tipo, nunca el total | Si cambia la cantidad, lo que va por lote no debe crecer (RN-01) |
| `activities` y `blocks` van aparte | Una actividad es qué hay que hacer; un bloque, qué parte se hace cada día (RN-02) |
| `baseline_blocks` no cambia al reprogramar | Permite comparar contra el plan original, contra el vigente o contra los dos (pregunta 19) |
| `slot_start` y `slot_end` solo se llenan al reprogramar un día ya trabajado | Mover el resto no debe reescribir a qué hora se hizo lo de hoy |
| La plantilla y el horario tienen fecha de inicio | Cambiarlos no altera los días pasados (RN-10) |
| `attendance` solo guarda excepciones | Un día sin fila sigue a la plantilla |
| La fecha de la línea es opcional | Casi siempre es la del pedido; repetirla permitiría que se contradigan |
| El estado se guarda en la O.P.P. | Es el dato que piden otras áreas; se recalcula en la misma transacción que lo cambia |
| La versión del programa es el último `changes.id` | Un solo número dice si lo que se mira sigue vigente |

## Lo que la base no deja pasar

| Regla | Cómo |
|---|---|
| Número de pedido y O.P.P. sin repetir | `UNIQUE` |
| Cantidades y minutos mayores que cero, avance de 0 a 100 | `CHECK` |
| Estados, prioridades, tipos y modos conocidos | `CHECK` |
| Una sola espera abierta por actividad | Índice único parcial `uq_waits_open` |
| No entregar más de lo pedido | Disparador `delivered` |
| Lo programado de cada actividad suma su trabajo total | Disparador `work`, al final de la transacción |
| El registro de cambios no se edita ni se borra | Disparador `keep` |

Quien administra la base puede quitar un disparador o vaciar una tabla con `TRUNCATE`. El registro protege de errores y de la aplicación, no de quien tiene la clave de administración.

## Datos personales

Solo se guarda el nombre de quien tiene cuenta. De la gente de planta, la cantidad por área (pregunta 21). La contraseña se guarda resumida con scrypt y de cada sesión solo su resumen SHA-256.
