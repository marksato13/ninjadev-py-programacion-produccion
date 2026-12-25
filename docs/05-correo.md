# Correo e IA: propuesta en modo de prueba

Esto **amplía el alcance**: no está en `01-requisitos.md` y la persona cliente no lo ha pedido por escrito. Mark aprobó construirlo en modo de prueba, con correos inventados. Lo que falta saber es la pregunta 25.

## Recorrido

1. Llega un correo. Si trae las siete columnas del desglose, en un `.xlsx` o pegadas en el texto, se lee sin IA.
2. Si es texto libre, lo interpreta una IA. Hoy hay un simulador (`simulated`): no usa la red ni cuesta nada.
3. Queda un borrador en «Correo». Al revisarlo se abre el registro de pedido ya relleno.
4. Una persona completa lo que falta y guarda. Ni el lector ni la IA guardan pedidos.
5. `app/tareas.py` prepara solo tres correos, que se leen en «Correo» y **no se envían**:
   - el aviso de O.P.P. en riesgo, cada día de trabajo desde las 08:00 (RF-09, RF-10);
   - la hoja del día siguiente, desde las 16:30 (RF-17);
   - el resumen de la semana, su último día de trabajo desde las 16:30 (RF-16).

El aviso y el resumen son cuentas, sin IA. Usan las mismas reglas que las pantallas: `backend/app/motor/indicadores.py` repite `frontend/lib/plan.ts`, y una prueba en cada lado fija los mismos resultados.

Sin IA todo sigue funcionando (RNF-01). La familia de cada O.P.P. no viene en el correo: la elige la persona.

## Dónde está

| Pieza | Archivo |
|---|---|
| Leer el mensaje y proponer el borrador | `backend/app/modules/correo/lector.py` |
| Texto del aviso y del resumen | `backend/app/modules/tablero/informes.py` |
| Bandeja y correos preparados | `backend/app/modules/correo/service.py` |
| Leer el buzón de Outlook | `backend/app/modules/correo/outlook.py` |
| Correos inventados | `backend/app/modules/correo/ejemplo.py` |
| Pantalla | `frontend/components/screens/mailbox.tsx` |

Para usar una IA de verdad se escribe una función `Interpreter` (recibe texto, devuelve un borrador) y se pasa a `correo.receive`.

## Conexión con Outlook: construida y apagada

`app/tareas.py` puede leer un buzón de Microsoft 365 con Microsoft Graph cada cinco minutos. **Está apagada**: solo se ha probado con un Microsoft simulado (`backend/tests/api/test_buzon.py`), nunca con un buzón real.

- Solo hace consultas (`GET`). No envía, no mueve y no borra nada en Outlook.
- Solo descarga los correos de los remitentes de «Ajustes», «Correo». De los demás ve remitente, asunto e identificador para descartarlos, y no guarda nada.
- El remitente se puede falsificar. Se exige que Microsoft confirme el dominio (`compauth=pass` en `Authentication-Results`). Si no lo confirma, el correo aparece con un aviso y sin su texto.
- Mira la bandeja de entrada de los últimos 7 días. No mira «Correo no deseado».
- Los correos se borran de este sistema al cumplir su plazo, también los pendientes. Las copias de respaldo los conservan hasta que se borra la copia.
- Sin remitentes o sin plazo no se consulta nada. Los dos los decide la empresa (pregunta 25): entran vacíos.
- En una base de ejemplo no entra ningún correo real, aunque estén los datos de acceso.
- No usa IA: el texto libre queda «No se reconoció un pedido».

Solo sirve para cuentas de empresa (Microsoft 365). Un Outlook personal necesita otra forma de entrar, que no está construida.

### Para encenderla

Primero, la autorización escrita de la empresa (#56). Después, quien administre su Microsoft 365:

1. Crea un buzón compartido solo para pedidos.
2. En el buzón de siempre, crea una regla que **redirija** (no «reenvíe») lo de los remitentes elegidos. Reenviar cambia el remitente.
3. Registra una aplicación en Entra ID y le crea una clave. **No** le da `Mail.Read` en Entra: ese permiso abre todos los buzones y se suma al siguiente.
4. En Exchange Online le asigna el rol `Application Mail.Read` limitado a ese buzón ([RBAC for Applications](https://learn.microsoft.com/en-us/exchange/permissions-exo/application-rbac)). Tarda entre 30 minutos y 2 horas en valer.
5. Comprueba con `Test-ServicePrincipalAuthorization` que la aplicación no alcanza ningún otro buzón.

En el servidor, en una base que no sea la de ejemplo, se ponen en `.env` `OUTLOOK_TENANT`, `OUTLOOK_CLIENT_ID`, `OUTLOOK_CLIENT_SECRET` y `OUTLOOK_MAILBOX`, y se vuelve a crear el servicio `tareas`. La clave se escribe allí, nunca en el repositorio ni en un chat, y caduca: hay que renovarla. Para apagarla se vacían; la empresa puede quitar el permiso cuando quiera.

Falta comprobar con un correo real que la redirección conserva el veredicto de Microsoft. Si no lo conserva, los correos saldrán con el aviso «Microsoft no confirma…» en vez de leerse.

## Antes de usarlo con correos reales

- Autorización escrita de la empresa para leer sus correos y, aparte, para enviarlos a una IA externa (#56).
- Un buzón dedicado: los pasos de arriba.
- A quién se envían la hoja, el aviso y el resumen, y a qué hora.
- Cuánto tiempo se guardan los correos, y también las copias de respaldo. Su texto no entra en el registro de cambios, para que se pueda borrar.
- De quién se aceptan correos.
