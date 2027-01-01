# Matriz de funciones

Qué hace cada módulo hoy, con qué se prueba y qué le falta. Revisado el 2027-01-01. «Completo» significa servidor, pantalla, permisos, errores y pruebas; no que la persona cliente lo haya validado.

| Módulo | Qué hace | Pruebas | Qué falta | Acción |
|---|---|---|---|---|
| Acceso y cuentas | Entrar, dos pasos, recuperar la contraseña, cargos y permisos | `test_acceso`, `test_cuentas`, `test_permisos`, `seguridad.spec` | Enviar el enlace por correo | KEEP |
| Pedidos | Registrar, pegar desde Excel, corregir, anular, entregar a almacén | `test_pedidos`, `test_anular`, `trabajo.spec` | Cerrar, suspender, reanudar y cambiar lo ya empezado | IMPLEMENT |
| Programa | Repartir con dependencias, capacidad y feriados; reprogramar y comparar con el original | `tests/motor`, `test_programa`, `flujo.spec` | Secuencias por producto (pregunta abierta) | KEEP |
| Hoja y avance | Hoja del día, avance, esperas y asistencia | `test_programa`, `test_entregas`, `trabajo.spec` | Confirmar cómo se cuentan las unidades terminadas (pregunta 28) | VERIFY |
| Ventas | Solicitudes, clientes, contactos y cotizaciones | `test_ventas`, `ventas.spec` | Pasar de cotización a pedido enlazado con su cliente | IMPLEMENT |
| Almacén | Materiales, entradas, salidas, reservas y necesidades | `test_almacen`, `abastecer.spec` | Lista de materiales por producto | IMPLEMENT |
| Compras | Requerimientos, órdenes, recepción y proveedores | `test_almacen`, `abastecer.spec` | Comparar ofertas | IMPLEMENT |
| Calidad | Lista de control, inspecciones y no conformidades | `test_calidad`, `entregar.spec` | Evidencias adjuntas | IMPLEMENT |
| Despacho e instalación | Despachos, cuadrillas y obras | `test_calidad`, `entregar.spec` | Documento de entrega | IMPLEMENT |
| Mantenimiento | Máquinas, plan preventivo y órdenes | `test_mantenimiento`, `dirigir.spec` | Restar la máquina parada de la capacidad | IMPLEMENT |
| Gerencia | Indicadores de todas las áreas | `test_mantenimiento`, `dirigir.spec` | Costos y comparación entre periodos | IMPLEMENT |
| Correo | Leer pedidos, preparar hoja, riesgos y semana | `test_correo`, `test_buzon`, `test_lector`, `correo.spec` | Enviar. Outlook está construido y apagado | VERIFY |
| Asistente | Responder sobre el programa con reglas propias | `asistente.spec` | Proveedor externo: apagado, espera autorización | VERIFY |
| Web pública | Productos, servicios, artículos y contacto | `test_web`, `web.spec`, `portal.spec` | Nada pendiente para la demostración | KEEP |
| Operación | Copia diaria probada, copia cifrada, despliegue con vuelta atrás | CI y ensayos en contenedores | Destino externo y alertas a una persona | IMPLEMENT |
