# Análisis y diseño

Cómo funciona el sistema por dentro y qué requisito cubre cada parte. Parte del [borrador 4 de los requisitos](01-requisitos.md), que **la persona cliente todavía no ha aprobado** ([#55](https://github.com/marksato13/ninjadev-py-programacion-produccion/issues/55)). Mark decidió el 24 de diciembre de 2026 construir la base y la lógica sin esperar esa aprobación. Lo que depende de una respuesta suya está como dato que se cambia, no como regla fija: mira [Lo que falta confirmar](#lo-que-falta-confirmar).

Las tablas están en [05-modelo-de-datos.md](05-modelo-de-datos.md) y las decisiones técnicas en el [ADR 0002](adr/0002-arquitectura.md).

## Quién lo usa

```mermaid
flowchart LR
  S(["Supervisión"]) --> SIS["Sistema"]
  P(["Planificación"]) --> SIS
  SIS -. "hoja impresa o texto" .-> L(["Producción y líderes"])
  L -. "avance de palabra o en papel" .-> S
  P -. "entrega registrada" .-> A(["Almacén"])
```

Este documento describe **el programa de producción**, que es lo que pidió la persona cliente. Ahí trabajan supervisión y planificación; nadie ha dicho todavía que los líderes de área lo usen directamente (preguntas 1 y 23). Las demás áreas, con sus diez cargos, son una propuesta: están en el [ADR 0003](adr/0003-areas-y-web-publica.md).

Estos son los permisos iniciales de esos dos cargos en producción. Se cambian en Ajustes.

| Permiso | Supervisión | Planificación |
|---|:---:|:---:|
| Ver todo | Sí | Sí |
| Registrar pedidos, avance, esperas y entregas | Sí | Sí |
| Cambiar presentes, personas por actividad y horas extra desde mañana | Sí | Sí |
| Correr la fecha de una O.P.P. | Sí | Sí |
| Dar prioridad alta, o poner una O.P.P. primero | Sí | No (RN-11) |
| Corregir cliente, cotización, productos y fechas de un pedido | Sí | Sí |
| Anular un pedido | Sí | No (pregunta 26) |
| Corregir el catálogo de actividades | Sí | Sí |
| Ver el registro de cambios | Sí | Sí |
| Cambiar la plantilla de un área | Sí | No |
| Poner y quitar feriados | Sí | No |
| Crear, corregir y dar de baja cuentas | Sí | No |
| Deshacer el último cambio, si es propio | Sí | Sí |

Los permisos se comprueban en el servidor. La pantalla oculta lo que no se puede hacer, pero no es la que lo impide.

## Casos de uso

| Código | Caso | Quién | Requisitos |
|---|---|---|---|
| CU-01 | Entrar y salir | Ambos | RNF-03 |
| CU-02 | Registrar un pedido con su desglose | Ambos | RF-02, RF-03, RF-04, RF-15, RN-06, RN-07 |
| CU-03 | Ver la semana y la capacidad libre | Ambos | RF-01, RF-21, RN-09 |
| CU-04 | Reprogramar | Ambos, con límites | RF-05, RN-05, RN-11, RN-13 |
| CU-05 | Repartir personas y horas extra | Ambos | RF-06, RF-18, RN-10 |
| CU-06 | Sacar la hoja del día | Ambos | RF-07, RF-17, RF-20 |
| CU-07 | Anotar avance y minutos reales | Ambos | RF-08, RF-19, RN-08, RN-12 |
| CU-08 | Marcar y cerrar una espera | Ambos | RF-10, RN-04 |
| CU-09 | Entregar a almacén | Ambos | RF-14, RN-08 |
| CU-10 | Revisar cumplimiento y atrasos | Ambos | RF-09, RF-16 |
| CU-11 | Deshacer | Quien hizo el cambio | RNF-03 |
| CU-12 | Corregir un pedido | Ambos, la prioridad solo supervisión | RF-02, RN-07, RN-11 |
| CU-13 | Poner un feriado | Supervisión | RN-09 |
| CU-14 | Mantener el catálogo | Ambos | RF-15 |
| CU-15 | Administrar cuentas y consultar el registro | Supervisión; el registro, ambos | RNF-03 |
| CU-16 | Anular un pedido | Supervisión | RNF-03, pregunta 26 |

### CU-02 · Registrar un pedido con su desglose

1. La persona escribe el pedido y sus líneas. Cada línea es una O.P.P.
2. Pega las columnas del desglose: O.P.P., cantidad, área, actividad, minutos y tipo.
3. El sistema enseña dónde cabría cada actividad y qué fechas no se cumplirían.
4. La persona guarda. En una sola transacción quedan el pedido, sus actividades, su programa y su plan original.

| Si pasa esto | Entonces |
|---|---|
| Una O.P.P. vacía, una cantidad distinta o un área que no existe | Se señala cada línea con su error y no se guarda nada |
| El número de pedido o la O.P.P. ya existen | Se rechaza y se dice cuál |
| Hay trabajo que no entra en las semanas programables | Se dice cuántos minutos faltan y no se guarda nada |
| Cabe, pero después de la fecha comercial | Se avisa y se puede guardar (RN-07) |

Un pedido nuevo usa los huecos que hay desde el siguiente día laborable. Nunca mueve a otro: para eso está reprogramar.

### CU-04 · Reprogramar

1. La persona elige la O.P.P., desde qué día y hora, y cuántos minutos extra se permiten.
2. El sistema calcula tres salidas a la vez: ponerla primero, ponerla primero con horas extra, o correr su fecha.
3. Enseña qué se mueve, qué O.P.P. terminan más tarde y cuántas horas extra pide cada salida.
4. La persona escribe el motivo y confirma una.

| Si pasa esto | Entonces |
|---|---|
| Alguien guardó otro cambio mientras miraba | Se rechaza y se vuelve a calcular: no se confirma algo que no se vio |
| Es planificación y elige ponerla primero | Se rechaza: la prioridad la fija supervisión |
| El día elegido es hoy, pasado o no se trabaja | Se rechaza: la hoja de hoy ya está repartida |
| Una actividad está a medias | Se cierra lo hecho y solo se programa lo que falta |
| Una actividad está en espera | No se mueve hasta que se cierre la espera |

```mermaid
sequenceDiagram
  actor P as Supervisión
  participant W as Pantalla
  participant A as API
  participant M as Motor
  participant D as PostgreSQL
  P->>W: O.P.P., día, hora y minutos extra
  W->>A: POST /reschedule/preview
  A->>D: lee el programa y su versión
  A->>M: programa + petición + hora actual
  M-->>A: tres simulaciones
  A-->>W: simulaciones y versión 41
  P->>W: elige una y escribe el motivo
  W->>A: POST /reschedule con la versión 41
  A->>D: toma el turno de escritura
  alt la versión sigue siendo 41
    A->>M: calcula otra vez, con los datos de la base
    A->>D: programa, horas extra, prioridad y motivo
    D->>D: comprueba que no se perdió trabajo
    A-->>W: programa nuevo, versión 42
  else ya cambió
    A-->>W: 409, se vuelve a simular
  end
```

La pantalla nunca manda el resultado, solo la petición. El servidor lo calcula de nuevo antes de guardarlo.

### CU-07 · Anotar avance y minutos reales

1. La persona marca el porcentaje de una actividad del día, y si quiere los minutos y el motivo de la espera.
2. El sistema guarda y actualiza el estado de la O.P.P. en la misma transacción.

| Si pasa esto | Entonces |
|---|---|
| Los minutos no se entienden | Se avisa y se conserva el valor anterior (RF-19) |
| Llega al 100 % con una espera abierta | La espera se cierra y se cuentan sus minutos de turno |
| Todas las actividades llegan al 100 % | La O.P.P. pasa a culminada |

### CU-08 · Marcar y cerrar una espera

Se elige la actividad, el motivo y cuándo se resolvería. «Otro» pide explicación. Al cerrarla, el tiempo muerto son los minutos de turno que pasaron: ni noches, ni refrigerio, ni domingos. Una actividad tiene como mucho una espera abierta.

### CU-09 · Entregar a almacén

Se anota la cantidad de hoy. No se puede entregar más de lo que falta, ni siquiera si dos personas guardan a la vez. Tampoco más de lo que está terminado según el avance anotado, salvo que supervisión lo autorice con un motivo, que queda en el registro (provisional, pregunta 28). Al completar la cantidad, la O.P.P. queda entregada.

### CU-11 · Deshacer

Devuelve cada fila al valor que tenía. Solo sirve para el último cambio y solo para quien lo hizo; si otra persona guardó algo después, se rechaza. Lo deshecho queda en el registro como un cambio más.

### CU-12 · Corregir un pedido

Se corrigen cliente, cotización, prioridad, productos y fechas. El programa no se mueve: si una fecha deja de cumplirse, se avisa antes de guardar. La cantidad y el desglose no se corrigen aquí, porque de ellos salen los minutos programados; cambiarlos con trabajo ya hecho es una regla que la persona cliente no ha dado.

### CU-13 · Poner un feriado

Solo desde mañana. El trabajo que ya tenía ese día no se mueve solo: aparece como sobrecarga y sale al reprogramar, aunque se empiece después del feriado.

### CU-15 · Cuentas

Nadie se da de baja ni se cambia el cargo a sí mismo, así siempre queda alguien que administre las cuentas. Lo que puede hacer cada cargo se cambia en Ajustes ([ADR 0003](adr/0003-areas-y-web-publica.md)). Dar de baja, cambiar el cargo o poner otra contraseña cierra las sesiones de esa cuenta. Un cambio de cuenta queda en el registro, pero no se deshace.

Quien olvida su contraseña pide un enlace a quien administra: vale una vez, caduca en una hora y nadie más ve la contraseña nueva. Cada persona puede activar la verificación en dos pasos desde su nombre: al entrar se pide también un código de su teléfono. Un cargo puede exigirla, y entonces quien lo tenga no hace nada más hasta configurarla. Si pierde el teléfono y los códigos de recuperación, se la quita quien administra, o `python -m app.cli sin-codigo <usuario>` en el servidor.

### CU-16 · Anular un pedido

Sale entero del programa: libera su sitio y el material que tenía reservado. Pide el motivo y se puede deshacer enseguida, como cualquier cambio. No se borra nada: el número queda ocupado, y lo trabajado y el motivo siguen en el registro. Si alguna O.P.P. ya tiene unidades en almacén se rechaza, porque ese producto existe y la persona cliente no ha dicho qué se hace con él.

## Estados de una O.P.P.

```mermaid
stateDiagram-v2
  [*] --> Pendiente
  Pendiente --> EnProceso: primer avance o entrega
  EnProceso --> Pendiente: se corrige el avance a 0
  EnProceso --> Culminado: todas las actividades al 100 %
  Culminado --> EnProceso: se corrige un avance
  EnProceso --> Entregado: se entrega toda la cantidad
  Culminado --> Entregado: se entrega toda la cantidad
  Entregado --> [*]
  EnProceso: En proceso
```

Nadie escribe el estado a mano: sale del avance y de las entregas.

## Cómo está construido

```mermaid
flowchart TB
  API["api: rutas, permisos y validación"] --> T["tablero"]
  API --> PL["planificación"]
  API --> C["cuentas"]
  T --> PL
  PL --> PE["pedidos"]
  PL --> AV["avance"]
  PL --> AL["almacén"]
  PL --> N["núcleo"]
  AL --> PE
  AL --> N
  N --> C
  PL --> M["motor: cálculo puro"]
  T --> M
  N --> M
```

| Módulo | Es dueño de |
|---|---|
| Núcleo | Áreas, plantilla, horario, feriados, familias, valores y registro de cambios |
| Cuentas | Usuarios, sesiones, cargos y permisos |
| Pedidos | Pedidos y O.P.P., con su estado |
| Planificación | Actividades, programa, plan original, presentes, horas extra y esperas |
| Avance | Porcentaje y minutos reales |
| Almacén | Entregas, materiales, movimientos y reservas |
| Ventas, Compras, Calidad, Despacho, Mantenimiento, Gerencia, Correo y Web | Lo de su área ([modelo de datos](05-modelo-de-datos.md), [ADR 0003](adr/0003-areas-y-web-publica.md)) |
| Tablero | Nada: reúne lo de los demás para las pantallas |

Un módulo no toca las tablas de otro; le habla a su `service.py`. Lo vigila `backend/tests/test_modulos.py`.

### Cómo se protege lo que se guarda

- **Todo o nada.** Cada petición es una transacción.
- **De uno en uno.** Las escrituras hacen cola, así que dos personas no se pisan.
- **La base también vigila.** Rechaza estados que no existen, entregas de más y cualquier programa que pierda o invente minutos de trabajo, aunque el error venga de la aplicación.
- **Queda registro.** Un disparador anota cada fila antes y después. Ese registro no se puede editar ni borrar desde la aplicación.
- **Lo ven los demás.** Cada cambio sube la versión del programa; las pantallas la preguntan cada pocos segundos (RNF-04).

### Cómo se calcula

El motor recibe el programa, la petición y la hora, y devuelve el resultado. No consulta la base ni el reloj. Sus reglas:

1. Los minutos son de una persona; con más gente la actividad dura menos, salvo por lote.
2. Nada pasa de la capacidad del área: personas presentes × minutos del turno, más las horas extra aprobadas.
3. Un paso no empieza antes de que pueda empezar tras el anterior de su O.P.P. (RN-03).
4. Lo anterior a la fecha y hora elegidas no se toca.
5. Una O.P.P. de prioridad normal no retrasa a una alta.

La entrada que usa la API está en `motor/plan.py` y `motor/reprogramar.py`. Las cuentas de cumplimiento están en `motor/indicadores.py`.

## De cada requisito a su prueba

Estado al cerrar esta versión: **Hecho** quiere decir que está en el servidor y en su pantalla, con prueba automática. Las pruebas de `frontend/e2e` recorren cada caso de uso en el navegador contra una base real. No quiere decir que la persona cliente lo haya aceptado.

| Requisito | Caso | Datos | API | Prueba | Estado |
|---|---|---|---|---|---|
| RF-01 Semana | CU-03 | `blocks` | `GET /plan` | `test_programa` | Hecho |
| RF-02 Pedidos | CU-02 | `customer_orders`, `order_lines` | `POST /orders` | `test_pedidos` | Hecho |
| RF-03 Desglose | CU-02 | `activities` | `POST /orders`, `/orders/preview` | `test_pedidos` | Hecho |
| RF-04 Reparto | CU-02 | `blocks` | `POST /orders` | `motor/test_reprogramar` | Hecho |
| RF-05 Reprogramar | CU-04 | `blocks`, `reschedules` | `/reschedule/preview`, `/reschedule` | `test_programa`, `motor/test_reprogramar` | Hecho |
| RF-06 Personas | CU-05 | `blocks.people` | `PUT /blocks/{id}/people` | `test_programa` | Hecho |
| RF-20 Excel de la semana | CU-06 | `blocks`, `progress` | `GET /plan` | `frontend/lib`, `frontend/e2e` | Hecho, en `.xlsx` con formato propio; el de la empresa espera su archivo (#56) |
| RF-07, RF-17 Hoja, texto y Excel del día | CU-06 | `blocks` | `GET /plan` da los horarios | `motor/test_plan`, `frontend/lib` | La hoja y el `.xlsx` se arman en la pantalla |
| RF-08 Avance | CU-07 | `progress` | `PUT /blocks/{id}/progress` | `test_programa` | Hecho |
| RF-09, RF-16 Atrasos y SPI | CU-10 | `baseline_blocks`, `progress` | `GET /plan` da los datos | `motor/test_plan`, `frontend/lib` | El índice se calcula en la pantalla |
| RF-10 Esperas | CU-08 | `waits`, `wait_reasons` | `POST /waits`, `/waits/{id}/close` | `test_programa` | Hecho |
| RF-14 Parciales | CU-09 | `deliveries` | `POST /lines/{code}/deliveries` | `test_pedidos`, `test_concurrencia` | Hecho |
| RF-15 Catálogo | CU-02, CU-14 | `activity_types` | `/catalog`; también se llena al registrar | `test_ajustes` | Hecho; los códigos los pone la empresa |
| RF-18 Plantilla | CU-05 | `area_staffing`, `attendance` | `POST /areas/{area}/staff`, `PUT …/present` | `test_programa` | Hecho |
| RF-19 Minutos reales | CU-07 | `progress.actual_minutes` | `PUT /blocks/{id}/progress` | `test_programa`, `frontend/lib` | Hecho |
| RF-21 Capacidad libre | CU-03 | `area_staffing`, `blocks` | `GET /plan` da los datos | `frontend/lib` | Se calcula en la pantalla |
| RF-11, RF-12, RF-13 | | | | | Para después, según los requisitos |
| RNF-01 Sin IA | | | | | El sistema no llama a ninguna |
| RNF-02 Respaldo | | Toda la base | | El CI copia, restaura y compara | Hecho y activado en el servidor de pruebas |
| RNF-03 Permisos y registro | CU-01, CU-11, CU-15 | `users`, `sessions`, `changes`, `change_rows` | Todas | `test_cuentas`, `test_base`, `test_ajustes` | Hecho |
| RNF-04 Al momento | | `changes` | `GET /plan/version` | `test_programa`, `frontend/e2e` | Hecho: hasta unos 5 s |

| Regla | Dónde se cumple |
|---|---|
| RN-01 | `activities.kind` y `minutes`; el disparador `work`; `motor/plan.py` |
| RN-02, RN-03, RN-05, RN-11, RN-13 | `motor/reprogramar.py` |
| RN-04 | `motor/plan.py` (`worked_between`), `waits.lost_minutes` |
| RN-06 | `order_lines.code` único |
| RN-07 | `POST /orders/preview`, y rechazo si no entra; aviso al corregir una fecha |
| RN-08 | `pedidos/service.py` (`set_status`) |
| RN-09, RN-10 | `work_schedules`, `holidays`, `area_staffing`, todos con fecha |
| RN-12 | `GET /plan` retira lo entregado que ya no tiene trabajo en los días que se enseñan |

## Lo que falta confirmar

Cada respuesta cambia un dato, no el programa, salvo donde se dice.

| Pregunta | Qué se puso mientras tanto | Dónde se cambia |
|---|---|---|
| 2 · Rutas por familia | Las cinco del borrador | `family_steps` |
| 3 · Solape por lotes | Al reprogramar, un paso puede seguir al anterior el mismo día, sin medir lotes | **Cambia el motor** |
| 4 · Minutos por unidad o total | Se guardan por unidad o por lote, con su tipo | `activities.kind` |
| 5 · Horario, feriados y extra | RN-09, ningún feriado, tope de 150 min extra por persona | Feriados, en Ajustes; lo demás en `work_periods` y `overtime_per_person` |
| 7 · Quién crea la O.P.P. | Entra como dato y no se repite | Ninguno; numerarla sola sería nuevo |
| 9 · Parciales | Se registran con fecha y cantidad | `deliveries` |
| 15, 16 · Gente en Generales, Madera y Pintura | Sin cifra: hasta ponerla, el área no tiene capacidad | `area_staffing` |
| 17 · Secado y curado | No se espera nada | **Cambia el motor** |
| 18 · Actividad larga | No se parte por debajo de 30 minutos | `min_piece_minutes` |
| 19 · Contra qué se compara | Se guardan los dos planes; se mide con el original | `compare_with` |
| 20 · Trabajo fuera del desglose | No se puede anotar | **Es función nueva** |
| 21 · Nombres | Solo cantidad de personas | **Es función nueva** |
| 22 · Cómo se mide | Con el avance; en plazo desde 0,95 y en riesgo desde 0,90 | `measure_with`, `spi_on_track`, `spi_at_risk` |
| 23 · Quién anota | Supervisión y planificación | Permisos, en Ajustes |
| 26 · Anular un pedido | Lo hace supervisión, entero y solo si nada entró a almacén | `cancel_order` en `planificacion` |
