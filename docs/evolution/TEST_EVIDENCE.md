# Evidencia de pruebas

Resultados reales, con fecha. El CI repite la suite completa en cada PR.

| Fecha | Cambio | Servidor | Web | Navegador |
|---|---|---|---|---|
| 2027-01-01 | Línea base de la auditoría | 430 pasan | 41 pasan | 90 pasan |
| 2027-01-01 | Acceso: enlace de recuperación y dos pasos | 462 pasan, en partes | Tipos y estilo sin avisos | 14 de 14 en acceso, ajustes y seguridad; el resto, en el CI |
| 2027-01-01 | Cuenta de la base con permisos mínimos | 480 pasan, en partes | 41 pasan | 92 de 92, con la API en la cuenta limitada |

Ensayo del despliegue de ese cambio, con contenedores propios: de la versión anterior a la nueva sin pasos manuales, copia y restauración con 60 tablas idénticas, y vuelta atrás automática de una versión que migra y se rompe.

| Fecha | Ensayo con la composición del servidor | Resultado |
|---|---|---|
| 2027-01-01 | Límites y disco de solo lectura, con la web, la API, las tareas, Caddy y PostgreSQL | Todo responde, también tras reiniciar. Con 40 entradas a la vez la API llegó a 167 MB de 512 |
| 2027-01-01 | ZAP con sesión de supervisión: recorrido del sistema y ataque a 102 operaciones de la API | 0 fallos, 0 respuestas 500 y 0 errores de la base en unas 7.600 peticiones |

Servidor en esa fecha: 489 pruebas pasan, en partes.
