# Modelo de amenazas

Qué se protege, de quién y con qué. Revisado el 2027-01-01 contra el código, no contra la intención. Lo que falta está al final.

## Qué se protege

| Bien | Por qué importa |
|---|---|
| Programa, pedidos y avance | Un cambio falso desordena la planta |
| Clientes, contactos y solicitudes de la web | Son datos personales |
| Cotizaciones y compras | Tienen importes |
| Cuentas y permisos | Abren todo lo demás |
| Registro de cambios | Es la prueba de quién hizo qué |
| Identidad de la empresa cliente | No hay autorización para publicarla ([#56](https://github.com/marksato13/ninjadev-py-programacion-produccion/issues/56)) |

## Por dónde se entra

```
internet ── Caddy ─┬─ web (Next.js) ── API
                   └─ /api ──────────── API ── PostgreSQL
                            tareas ─────────────┘
                            buzón de Outlook (apagado)
                            asistente externo (apagado)
```

Solo Caddy tiene puertos abiertos. La base y la API no se ven desde fuera.

## Amenazas y controles

| Amenaza | Qué lo impide | Dónde se prueba |
|---|---|---|
| Probar contraseñas | Tope de intentos por cuenta y dirección, `scrypt`, segundo paso | `test_acceso.py`, `test_cuentas.py` |
| Agotar la memoria con muchas entradas | Cuatro cálculos a la vez y tope de memoria por contenedor | Ensayo con 40 a la vez |
| Robar la sesión | Cookie `HttpOnly`, `Secure` y `SameSite=Lax`; en la base solo su huella; caduca | `test_cuentas.py` |
| Seguir dentro tras la baja | Cambiar la contraseña, el cargo o dar de baja cierra las sesiones | `test_cuentas.py` |
| Entrar sin permiso a una ruta | La API exige sesión y permiso en cada ruta. Una ruta nueva sin permiso hace fallar las pruebas | `test_permisos.py` |
| Que otra web dé órdenes con la sesión abierta | `SameSite` y, aparte, se rechaza lo que el navegador marca como venido de otro sitio | `test_permisos.py` |
| Inyección SQL | Consultas con parámetros. Al deshacer, tablas y columnas salen del modelo, no de la petición | Semgrep, Bandit y ZAP |
| Código ajeno en la página | React escapa el texto; la política de contenido solo admite lo propio | ZAP |
| Enviar campos de más | La API rechaza la petición si trae un campo no declarado | Revisión del código y ZAP |
| Borrar las huellas | La cuenta de la API no puede modificar ni borrar el registro de cambios | `test_cuenta_de_la_base.py` |
| Abusar del formulario público | Tope por dirección y por hora, campo trampa, 1 MB como máximo | `test_web.py` |
| Archivo de Excel malicioso en un correo | Tope de tamaño, también descomprimido, de filas y de hojas. No se ejecuta nada | `test_lector.py` |
| Que el servidor pida direcciones internas | Ninguna dirección sale de lo que escribe la persona: Outlook y el asistente van a una fija | Revisión del código |
| Leer una copia robada | La copia que sale va cifrada y su clave no está en el servidor | CI |
| Dependencia con un fallo conocido | `pip-audit` y `npm audit` en cada PR | CI |
| Contraseña o clave en el repositorio | Gitleaks sobre todo el historial en cada PR | CI |
| Salir de un contenedor | Sin privilegios, disco de solo lectura, sin permisos de sistema | Ensayo de la composición |

`scrypt` usa n=16384, r=8, p=1 y una sal por contraseña. Se conserva: no hay motivo para migrar a Argon2id, que añadiría una dependencia.

## Datos personales: cuánto se guardan

| Dato | Plazo | Cómo se borra |
|---|---|---|
| Correos recibidos | El que fije supervisión en Ajustes | Solo, cada día |
| Sesiones y enlaces de contraseña | Hasta que caducan | Solo |
| Solicitudes de la web | **Sin plazo** | A mano, en la base |
| Contactos de clientes | Mientras hagan falta | Desde Clientes |
| Quién recibió un despacho | Lo que dure el despacho | A mano, en la base |
| Copias | 30 días en el servidor, 90 las cifradas | Solo |
| Registro de cambios | No se borra | No guarda filas de clientes, contactos, proveedores, cuadrillas ni despachos, para no retener esos datos |

El plazo de las solicitudes lo decide la empresa: [pregunta 27](02-preguntas.md).

## El historial del repositorio

El 2026-12-10 se retiró del historial material que no debía ser público. Queda trabajo por hacer del lado de GitHub, que solo puede pedir quien es dueño de la cuenta: [#66](https://github.com/marksato13/ninjadev-py-programacion-produccion/issues/66). Ninguna rama publicada lo contiene, y el CI rechaza archivos de ese tipo en todo el historial de la rama.

Gitleaks no encontró contraseñas ni claves en el historial, así que no hay secretos que revocar.

## Riesgos aceptados

- La política de contenido admite guiones en línea, porque Next.js los escribe en páginas ya hechas. Quitarlo obliga a dibujar cada página en cada visita.
- Las imágenes base y las acciones del CI se fijan por versión, no por huella.
- El tope de solicitudes por dirección vive en la memoria de la API: se pone a cero al reiniciar. El tope por hora, no.

## Qué falta

| Pendiente | Prioridad |
|---|---|
| Respuesta de GitHub Support sobre el historial | P0, no depende del código |
| Destino de las copias externas | P0, falta elegirlo |
| Borrado automático de solicitudes antiguas | Cuando la empresa fije el plazo |
| Avisar a una persona de entradas sospechosas | P2, con el medio de alertas |
| Prueba de intrusión por alguien ajeno al proyecto | Antes de usar datos reales |
