# Correo e IA: propuesta en modo de prueba

Esto **amplía el alcance**: no está en `01-requisitos.md` y la persona cliente no lo ha pedido por escrito. Mark aprobó construirlo en modo de prueba, con correos inventados. Lo que falta saber es la pregunta 25.

## Recorrido

1. Llega un correo. Si trae las siete columnas del desglose, en un `.xlsx` o pegadas en el texto, se lee sin IA.
2. Si es texto libre, lo interpreta una IA. Hoy hay un simulador (`simulated`): no usa la red ni cuesta nada.
3. Queda un borrador en «Correo». Al revisarlo se abre el registro de pedido ya relleno.
4. Una persona completa lo que falta y guarda. Ni el lector ni la IA guardan pedidos.
5. Cada tarde se prepara sola la hoja del día siguiente (`app/tareas.py`). No se envía.

Sin IA todo sigue funcionando (RNF-01). La familia de cada O.P.P. no viene en el correo: la elige la persona.

## Dónde está

| Pieza | Archivo |
|---|---|
| Leer el mensaje y proponer el borrador | `backend/app/modules/correo/lector.py` |
| Bandeja y hoja preparada | `backend/app/modules/correo/service.py` |
| Correos inventados | `backend/app/modules/correo/ejemplo.py` |
| Pantalla | `frontend/components/screens/mailbox.tsx` |

Para usar una IA de verdad se escribe una función `Interpreter` (recibe texto, devuelve un borrador) y se pasa a `correo.receive`.

## Antes de usarlo con correos reales

- Autorización escrita de la empresa para leer sus correos y, aparte, para enviarlos a una IA externa (#56).
- Un buzón dedicado, con su clave en el servidor y nunca en el repositorio.
- A quién se envía la hoja.
- Cuánto tiempo se guardan los correos. Su texto no entra en el registro de cambios, para que se pueda borrar.
- Decidir de quién se aceptan correos: el remitente de un correo se puede falsificar.
