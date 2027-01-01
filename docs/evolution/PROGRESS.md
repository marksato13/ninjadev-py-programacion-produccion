# Avance

Estados: `VERIFICADO` (con pruebas que pasan), `EN CURSO`, `PENDIENTE`, `BLOQUEADO` ([por qué](BLOCKERS.md)).

## P0

| Pieza | Estado | Prueba |
|---|---|---|
| Copia antes de migrar y vuelta atrás con la base | VERIFICADO | [#138](https://github.com/marksato13/ninjadev-py-programacion-produccion/pull/138), ensayo con contenedores |
| Tope del formulario público por dirección | VERIFICADO | `test_web.py` |
| Documentación de la API fuera de internet y política de contenido | VERIFICADO | #138 |
| Recuperar la contraseña con enlace de un solo uso | VERIFICADO | `test_acceso.py`, `seguridad.spec.ts` |
| Verificación en dos pasos, con códigos de recuperación | VERIFICADO | `test_acceso.py`, `test_totp.py`, `seguridad.spec.ts` |
| Exigir los dos pasos a cargos sensibles | VERIFICADO | `test_acceso.py`, `seguridad.spec.ts`. Ningún cargo los pide de entrada |
| Enviar el enlace por correo | PENDIENTE | Va con la cola de correo de P2 |
| Cuenta de la base con permisos mínimos | VERIFICADO | `test_cuenta_de_la_base.py`, las 92 de navegador y ensayo con contenedores |
| Restaurar la demostración, deshabilitado en el servidor | VERIFICADO | `test_cuenta_de_la_base.py` |
| Límites y privilegios mínimos de los contenedores | VERIFICADO | Ensayo de la composición completa |
| Cifrar las copias para llevarlas fuera | VERIFICADO | CI, con una carpeta local. [Guía](../BACKUP_RESTORE.md) |
| Copias fuera del servidor | BLOQUEADO | Falta elegir el destino |
| Modelo de amenazas y auditoría con herramientas | VERIFICADO | [Amenazas](../THREAT_MODEL.md), [auditoría](../audit/BASELINE_AUDIT.md), [deuda](../audit/TECHNICAL_DEBT.md) y [funciones](../audit/FEATURE_MATRIX.md) |
| Rechazar órdenes de otra web y peticiones enormes | VERIFICADO | `test_permisos.py` y ensayo con la composición |
| Limpieza del historial en GitHub | BLOQUEADO | La pide quien es dueño de la cuenta |

## P1

| Pieza | Estado | Prueba |
|---|---|---|
| Anular un pedido | VERIFICADO | `test_anular.py`, `trabajo.spec.ts` |
| Bloquear la entrega sin avance, con excepción autorizada | VERIFICADO | `test_entregas.py`, `test_pedidos.py`, `trabajo.spec.ts`. Provisional: pregunta 28 |
| Cerrar, suspender y reanudar un pedido | PENDIENTE | |
| Cambiar cantidades y actividades | PENDIENTE | |
| Cliente del pedido unido a la tabla de clientes | PENDIENTE | |
| Un solo cálculo de cumplimiento | PENDIENTE | |

P2 a P6: pendientes. Se detallan al empezar cada una.

## Para seguir en otra sesión

1. Lee este archivo, [DECISIONS.md](DECISIONS.md) y [BLOCKERS.md](BLOCKERS.md).
2. Sigue por la primera fila `PENDIENTE` de la prioridad más alta.
3. Actualiza estos archivos en el mismo PR que el cambio.
