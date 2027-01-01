# Auditoría de partida

Hecha el 2027-01-01 sobre `develop`. Cada hallazgo lleva una acción: conservar (KEEP), mejorar (REFACTOR), sustituir (REPLACE), quitar (REMOVE), actualizar (UPDATE), construir (IMPLEMENT) o comprobar (VERIFY). Lo que cuesta mantener está en [TECHNICAL_DEBT.md](TECHNICAL_DEBT.md) y lo que hace cada módulo en [FEATURE_MATRIX.md](FEATURE_MATRIX.md).

## Herramientas que se usaron

| Herramienta | Sobre qué | Resultado |
|---|---|---|
| pip-audit 2.10.1 | Dependencias de Python, también las de prueba | Sin fallos conocidos |
| npm audit | Dependencias de la web | Sin fallos conocidos |
| Trivy | Imágenes de la API y de la web, y sus Dockerfile | Ningún fallo alto o crítico que tenga arreglo. Un aviso bajo |
| Gitleaks | Todo el historial | Ninguna clave |
| Bandit 1.9.4 | `backend/app` y migraciones | 5 avisos medios y 1 bajo, revisados uno a uno: falsos positivos |
| Semgrep 1.190.0 | Python, TypeScript, React, Docker y OWASP Top 10 | 5 avisos, revisados: falsos positivos |
| ZAP, recorrido | Web pública y sistema con sesión de supervisión, en una copia local | 0 fallos. Avisos atendidos o explicados abajo |
| ZAP, ataque | 102 operaciones de la API con sesión de supervisión, en una copia local | 0 fallos, 0 respuestas 500 y 0 errores de la base en unas 7.600 peticiones |
| Vulture, Radon | Servidor | Código sin uso: ninguno confirmado. Complejidad: ver deuda |
| Knip | Web | Ningún componente sin uso |

Límites: el ataque de ZAP duró tres minutos y usó un solo cargo, así que las rutas que supervisión no puede usar solo se probaron hasta el rechazo. Se dejaron fuera las rutas de sesión y de cuentas, porque ZAP se cerraba la sesión a sí mismo. No se probó nada contra el servidor publicado. Ninguna de estas herramientas sustituye una prueba de intrusión hecha por otra persona.

## Lo que se encontró y se corrigió

| Hallazgo | Acción | Cambio |
|---|---|---|
| Enviado antes de que la página estuviera lista, el formulario de contacto ponía nombre y correo en la dirección web | REFACTOR | No se envía hasta que puede hacerlo bien. Prueba en `web.spec.ts` |
| La API aceptaba peticiones de cualquier tamaño | IMPLEMENT | 1 MB como máximo, en Caddy |
| Contra órdenes de otra web solo estaba la cookie | IMPLEMENT | La API rechaza lo que el navegador marca como venido de otro sitio |
| Nada avisaba si una ruta nueva olvidaba pedir permiso | IMPLEMENT | Prueba que recorre todas las rutas |
| La imagen de la web llevaba Playwright, que es para probar | REMOVE | Fuera de la imagen |
| Las respuestas decían con qué está hecha la web | REMOVE | Cabeceras quitadas en Caddy |
| Cámara, micrófono y ubicación no estaban negados | IMPLEMENT | `Permissions-Policy` |
| Las dependencias no se revisaban solas | IMPLEMENT | `pip-audit` y `npm audit` en cada PR |
| Las tareas impedían cargar el ejemplo en una instalación nueva | REFACTOR | No escriben hasta que hay cuentas (#144) |

## Avisos que se dejan, y por qué

| Aviso | Motivo |
|---|---|
| Consultas armadas con texto, en `nucleo/service.py`, `demo.py` y la migración 0002 | Lo que se inserta son tablas y columnas del modelo o constantes. Los valores van como parámetros |
| Posible inyección SQL en `/session` | ZAP comparó un 401 con un 429: era el tope de intentos. La base no registró ningún error |
| Guiones en línea en la política de contenido | Los escribe Next.js. Riesgo aceptado en el [modelo de amenazas](../THREAT_MODEL.md) |
| Formularios sin testigo contra órdenes ajenas | Lo cubren la cookie `SameSite` y la comprobación de origen |
| Datos en la dirección de `/contacto` | Los pone ZAP al recorrer. Una persona ya no puede provocarlo |
| Dockerfile sin `HEALTHCHECK` | La comprobación está en la composición |
| Cabeceras de aislamiento entre orígenes | No se usa nada que las necesite |

## Estado por área

| Área | Acción | Motivo |
|---|---|---|
| Monolito modular, FastAPI y SQLAlchemy | KEEP | Límites entre módulos probados en `test_modulos.py` |
| Motor de programación | KEEP | Funciones puras con casos propios |
| Registro de cambios por disparador | KEEP | La API no puede alterarlo |
| Next.js y CSS propio | KEEP | Sin librería de componentes que mantener |
| `scrypt` para contraseñas | KEEP | Parámetros adecuados y memoria acotada |
| Despliegue con copia y vuelta atrás | KEEP | Ensayado en contenedores |
| Estados del pedido | IMPLEMENT | Faltan cerrar, suspender y reanudar |
| Entregar sin avance | REFACTOR | Hoy solo avisa |
| Cliente del pedido | REFACTOR | Es texto libre, no apunta a la tabla de clientes |
| Listas largas | REFACTOR | Casi ninguna se pide por páginas |
| Requisitos | VERIFY | Sin validar por la persona cliente ([#55](https://github.com/marksato13/ninjadev-py-programacion-produccion/issues/55)) |
