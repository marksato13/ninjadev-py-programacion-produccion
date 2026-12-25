# Guía de validación con la persona cliente

> Se recorre el sistema del servidor de pruebas, con sesión de supervisión y datos inventados.
> Los prototipos siguen en su repositorio privado ([por qué](../prototipos.md)).
> Al terminar, supervisión puede dejar todo como estaba desde su nombre, con «Restaurar los datos de ejemplo».

Abre cada pantalla y pide a la persona cliente que explique un caso reciente antes de mostrar la solución propuesta. Las cantidades son inventadas. Anota la respuesta junto a la pregunta y deja pendiente cualquier decisión que requiera consultar a otra persona.

Las preguntas reúnen las pantallas y el [cuestionario de requisitos](../02-preguntas.md). Los números junto al lugar que mirar remiten a ese cuestionario. Algunas preguntas se retoman en dos pasos porque decidir qué programar y registrar qué ocurrió son decisiones distintas.

## 1. Registro del pedido

Menú: **Registro de pedido**.

| Qué parte mirar | Qué preguntarle a la persona cliente | Qué requisito aclara su respuesta |
|---|---|---|
| Líneas y desglose · 1 | ¿Quién carga las actividades y los minutos? Si Planificación envía Excel, ¿quién revisa y pega sus filas? | Fija el traspaso entre Planificación y Supervisión y quién responde por la carga. |
| Minutos del desglose · 4 | ¿Los minutos vienen por unidad o ya multiplicados? ¿Impresión va por lote? ¿Quién revisa esos tiempos y cada cuánto cambian? | Define la unidad, el cálculo de carga y el mantenimiento de los tiempos de referencia. |
| Código de cada línea · 7 | ¿Quién genera la orden de producción: Planificación a mano o el ERP? ¿Qué código recibe un trabajo interno sin venta? | Determina el origen del identificador y cómo registrar trabajos internos. |
| Importación · 8 | ¿El ERP exporta pedidos u órdenes en Excel o CSV? | Permite decidir qué columnas reutilizar y si conviene ofrecer una importación. |
| Catálogo y segunda carga | Si volvemos a pegar una orden ya iniciada, ¿qué datos se pueden reemplazar y cuáles deben conservarse? | Define el tratamiento de duplicados y la protección del avance real. |
| Corregir un pedido · 24 | Si cambia la cantidad de un pedido ya empezado, ¿qué se hace con lo ya trabajado? ¿Se recalcula lo que falta o se registra un pedido nuevo? | Permite corregir cantidad y desglose, que hoy no se pueden cambiar. |

## 2. Programa semanal

Menú: **Programa de la semana**.

| Qué parte mirar | Qué preguntarle a la persona cliente | Qué requisito aclara su respuesta |
|---|---|---|
| Agrupado por pedido · 2 | ¿Es correcta la ruta de cada familia: señal en fibra, señal en ACP, poste metálico, señal con estructura y concreto? ¿Programan también Serigrafía y Diseño? | Define las áreas y el orden de paso que debe representar el calendario. |
| Paso de un área a otra · 3 | ¿Puede Pintura empezar cuando recibe el primer lote de postes? ¿De qué depende? | Aclara cuándo se pueden solapar dos actividades. |
| Carga y capacidad · 5 | ¿Las horas extra deben aparecer separadas de la capacidad ordinaria? ¿Las aprueba Supervisión? ¿Qué feriados se trabajan? | Determina las horas disponibles y quién puede ampliarlas. |
| Celda del calendario | ¿Basta con ver dos actividades por celda y abrir las demás? | Decide cuánta información mostrar para que el calendario sea legible. |
| Volumen de la semana · 6 | ¿Cuántos pedidos quedan abiertos a la vez y cuántos entran en una semana normal? | Dimensiona el tablero y permite probar su lectura con un volumen realista. |
| Colores · 12 | En el programa actual, además del rojo de prioridad, ¿qué significa el verde? | Define la leyenda y qué dato justifica cada indicador visual. |
| Esperas entre áreas · 17 | ¿Cuándo hay que esperar por secado o curado en Pintura o Concreto? | Permite distinguir tiempo de espera y tiempo trabajado antes de habilitar la actividad siguiente. |

## 3. Reprogramación

Menú: **Reprogramar**.

| Qué parte mirar | Qué preguntarle a la persona cliente | Qué requisito aclara su respuesta |
|---|---|---|
| Comparación antes/después | Si un urgente retrasa otra orden, ¿puede aplicar el cambio Supervisión o debe acordarlo con Planificación? | Fija quién decide y en qué momento la simulación se vuelve un cambio aprobado. |
| Alternativa con horas extra · 5 | ¿Se pueden programar horas extra por adelantado o solo registrar las ya trabajadas? | Determina si esta alternativa puede formar parte del nuevo plan. |
| Alternativa de entrega parcial · 9 | ¿Se permite proponer una entrega en dos partes para este pedido? | Define cuándo ofrecer una salida parcial al conflicto de fechas. |
| Avance desde el corte · 19 | Después del cambio, ¿comparan el avance con el plan inicial, con el nuevo o con ambos? | Determina qué versiones guardar y qué referencia mostrar al medir cumplimiento. |

## 4. Asignación de personas

Menú: **Asignación de personas**.

| Qué parte mirar | Qué preguntarle a la persona cliente | Qué requisito aclara su respuesta |
|---|---|---|
| Responsable de asignar | ¿Supervisión distribuye el trabajo después de hablar con Producción, o lo asigna Planificación? | Define quién puede preparar y modificar las asignaciones. |
| Personas por actividad · 3 y 18 | Si se suman dos personas, ¿cuánto se acorta la actividad? ¿Cuáles son indivisibles? Por ejemplo, ¿una persona hace un embalaje de 19 horas o se reparte? | Define qué trabajo admite reparto y cómo estimar su duración. |
| Trabajo por lote · 4 | En Impresión, ¿el lote tarda lo mismo aunque se añada otra persona? | Evita reducir artificialmente la duración de procesos con tiempo fijo. |
| Dotación por área · 5, 15 y 16 | ¿Cuántas personas hay en cada área, especialmente en Carpintería de madera y Pintura? ¿Quién embala en Generales y con cuántas personas? | Completa la capacidad por área e identifica quién cubre el embalaje. |
| Disponibilidad y refuerzos | ¿Se pueden prestar personas entre áreas? ¿Las horas extra se asignan aquí o se anotan después? | Define qué refuerzos pueden utilizarse y cuándo afectan a la disponibilidad. |
| Asignación individual · 21 | ¿Basta indicar cuántas personas hacen una actividad o deben elegirse por nombre? | Aclara si se necesita una agenda por persona y cómo detectar quién queda libre. |

## 5. Hoja del día

Menú: **Hoja del día**.

| Qué parte mirar | Qué preguntarle a la persona cliente | Qué requisito aclara su respuesta |
|---|---|---|
| Horario impreso · 5 | ¿Se trabaja de lunes a jueves de 8 a 18, viernes de 8 a 17 y sábado de 8 a 12? ¿Cuándo corresponde el refrigerio de 13 a 14? | Valida los tramos laborables y evita asignaciones durante descansos. |
| Pie de firma · 10 | Además del operario, ¿firma el líder o el jefe de producción? ¿Esta hoja puede servir como tareo? | Define las firmas y si el formato sirve también como registro laboral. |
| Hoja por persona | ¿Quién la recibe, quién marca una actividad como terminada y quién carga los minutos reales? | Asigna responsabilidades distintas para distribución, cierre y registro. |
| Vista de impresión · 11 | Si se cae internet por la mañana, ¿basta la copia impresa para seguir trabajando? | Valida la continuidad en planta y qué información debe quedar en papel. |
| Recorrido desde Inicio | Al leer la hoja, ¿cada persona entiende qué hará mañana y a qué hora? | Comprueba si una persona puede ejecutar el plan usando la hoja sin explicación adicional. |

## 6. Tablero de avance

Menú: **Tablero de avance**.

| Qué parte mirar | Qué preguntarle a la persona cliente | Qué requisito aclara su respuesta |
|---|---|---|
| Entregas a Almacén · 9 | ¿Se registra aquí cada entrega parcial con su fecha y cantidad? | Define la trazabilidad de cada entrega y el saldo por orden. |
| Revisión de horas · 10 | ¿Quién revisa las horas antes de incorporarlas al seguimiento? | Determina cuándo se consideran revisados los datos y quién responde por ellos. |
| Captura tras una caída · 11 | Al volver internet, ¿basta transcribir aquí lo anotado en papel? | Valida el paso de recuperación después de trabajar con la hoja impresa. |
| Indicadores · 22 | ¿Se entienden «Cumplimiento del plan» y «Horas ganadas»? ¿Miden avance por porcentaje completado o por horas trabajadas? ¿Necesitan comparar por área, por pedido y en total? | Aclara el cálculo, los niveles de comparación y si los nombres se entienden en planta. |
| Actividad imprevista · 20 | Si alguien registra horas en una actividad ausente del desglose, ¿corrigen el desglose o registran una actividad nueva? | Define cómo reconocer el trabajo real y mantener su relación con el plan. |
| Usuario que registra · 23 | ¿Solo Supervisión carga el avance o también lo hacen los líderes de área? | Define los permisos y el origen de cada actualización. |

## 7. Ajustes y registro

Menú: **Ajustes y registro**.

| Qué parte mirar | Qué preguntarle a la persona cliente | Qué requisito aclara su respuesta |
|---|---|---|
| Feriados · 5 | ¿Qué feriados se trabajan? ¿Quién los decide y con cuánta anticipación? | Define el calendario y quién puede cambiarlo. |
| Catálogo | ¿La empresa ya tiene un código para cada actividad? ¿Quién lo mantiene? | Decide si el código sale de una lista existente o se crea aquí. |
| Cuentas · 23 | ¿Quiénes entrarán y con qué cargo? | Fija las cuentas y los permisos de la primera prueba. |

## 8. Cierre de la reunión

| Qué parte mirar | Qué preguntarle a la persona cliente | Qué requisito aclara su respuesta |
|---|---|---|
| Aprobación · 13 | ¿Quién aprueba el proyecto, con qué presupuesto y para qué fecha? | Identifica a la persona decisora y las condiciones de entrega. |
| Archivos del cliente · 14 | ¿La empresa autoriza por escrito el uso de sus archivos para este proyecto? | Determina qué materiales pueden emplearse y con qué autorización. |
