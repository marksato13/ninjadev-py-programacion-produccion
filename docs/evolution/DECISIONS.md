# Decisiones

| Fecha | Decisión | Por qué |
|---|---|---|
| 2027-01-01 | Se conserva scrypt (n=16384, r=8, p=1, sal por cuenta) | Es adecuado y no obliga a nadie a cambiar su contraseña. Argon2id añadiría una dependencia sin una mejora que hoy se note |
| 2027-01-01 | El segundo factor es un código por tiempo (RFC 6238), escrito con la biblioteca estándar y probado con los valores de la norma | Funciona con cualquier app, sin servicios externos ni SMS |
| 2027-01-01 | La clave del segundo factor se guarda entera en la base | El servidor la necesita para calcular el código. Quien lea la base o una copia podría generarlos: por eso las copias deben ir cifradas |
| 2027-01-01 | Cada código vale una sola vez y el freno es por cuenta | Un código visto por encima del hombro no sirve, y cambiar de dirección no da más intentos |
| 2027-01-01 | Cada cargo puede pedir los dos pasos; de entrada no los pide ninguno | Quién es sensible lo decide la empresa. Quien tenga ese cargo no queda fuera: al entrar solo puede configurarlos |
| 2027-01-01 | Quien administra crea un enlace de recuperación; no hay «olvidé mi contraseña» automático | Las cuentas no tienen correo y el sistema no envía ninguno todavía. El enlace dura 60 minutos y vale una vez |
| 2027-01-01 | El testigo del enlace va tras `#` en la dirección | El navegador no lo manda al abrir la página: no queda en los registros del servidor |
| 2027-01-01 | Dependencia nueva: `uqr` 0.1.3 (MIT, sin dependencias) | Dibuja el QR en el navegador. Así la clave no pasa por un servicio de imágenes |
| 2027-01-01 | La API entra a la base con una cuenta que solo lee y escribe filas | Un fallo en la API ya no puede borrar tablas, cambiar la estructura ni reescribir el registro de cambios |
| 2027-01-01 | La clave de esa cuenta se crea sola y vive en un volumen | No añade un paso manual al despliegue, que es automático, ni otro secreto que guardar |
| 2027-01-01 | Las copias siguen usando la cuenta de administración | Se hacen dentro de la máquina, sin pasar por la API. Separarlas exige otra cuenta con lectura total y protege poco más |
| 2027-01-01 | Restaurar el ejemplo no está disponible en el servidor | Lo pide el encargo (sección 26) y vacía también el registro de cambios |
| 2027-01-01 | Como mucho cuatro contraseñas se calculan a la vez | Cada una ocupa 16 MB: con muchas entradas juntas se agotaba la memoria. Las demás esperan su turno |
| 2027-01-01 | Las tareas automáticas no escriben hasta que haya cuentas | En una instalación nueva impedían cargar el ejemplo |
| 2027-01-01 | Las copias que salen se cifran con un certificado público, con `openssl` | La clave que las abre no está en el servidor, y no hace falta instalar nada |
| 2027-01-01 | El CI falla si una dependencia tiene un fallo conocido | Puede parar un PR que no tiene la culpa. Es preferible a no enterarse |
| 2027-01-01 | Se conserva `scrypt` | Está bien configurado. Argon2id añadiría una dependencia sin mejora clara |
| 2027-01-01 | Una entrega que pasa de lo terminado se bloquea; supervisión la autoriza con un motivo, que queda en el registro | Encargo de Mark. Cómo pasar del avance a unidades es provisional: pregunta 28 |
