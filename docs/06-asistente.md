# Asistente

Propuesta aprobada por Mark, sin validar con la persona cliente. No forma parte de los requisitos de `01-requisitos.md`.

Un robot en la esquina responde preguntas sobre el programa y prepara tareas repetitivas. **No usa IA**: no cuesta, no envía datos fuera y sigue funcionando sin internet externo (RNF-01). Se desactiva desde su panel y se vuelve a activar desde el menú de la cuenta; la elección se guarda en cada equipo.

## Qué hace

| Responde solo | Prepara, y la persona confirma | Nunca |
|---|---|---|
| Qué hay que atender | Anotar el avance de una actividad | Guardar sin que alguien pulse el botón |
| Cómo va una O.P.P. o un pedido y cuándo termina | Cerrar una espera resuelta | Elegir por su cuenta entre varias actividades |
| Dónde hay espacio | Preparar la hoja, el aviso de riesgo o el resumen (no se envían) | Enviar correos, borrar, tocar usuarios o ajustes |
| Qué está en espera, el trabajo del día por área y el cumplimiento | | |

Registrar un pedido y reprogramar se hacen en su pantalla: el asistente lleva a ella.

Usa las mismas rutas y permisos que el resto del sistema: no puede hacer nada que la persona no pueda hacer ya. Entiende frases sencillas; si no reconoce una, lo dice y muestra ejemplos.

## Flujo

```mermaid
flowchart LR
  A[Frase o botón] --> B{Entender}
  B -->|hoy: reglas| C[Orden de una lista cerrada]
  B -.->|futuro: IA| C
  C --> D[El sistema calcula con el programa]
  D --> E[Respuesta]
  D --> F[Cambio preparado]
  F --> G{La persona confirma}
  G -->|sí| H[Se guarda con su nombre y se puede deshacer]
  G -->|no| I[No pasa nada]
```

En el código: `understand` (frase a orden) y `reply` (orden a respuesta), en `frontend/lib/assistant.ts`. Una IA solo reemplazaría a `understand`. Las cifras las seguiría calculando `reply`, así que la IA no puede inventarlas.

## Si más adelante se conecta una IA

1. La llamada sale del servidor, nunca del navegador. La clave se guarda en el servidor, fuera del repositorio.
2. Se envía solo la frase y la lista de órdenes posibles. La frase puede traer nombres o números de pedido: por eso hace falta el permiso escrito de la empresa (#56, pregunta 25).
3. Lo que responde se valida contra la lista cerrada; si no encaja, se usan las reglas.
4. Tope de preguntas por día. Al llegar al tope, o si el servicio falla, siguen las reglas.

## Alternativas sin pagar

Consultado el 25 de diciembre de 2026. Estas condiciones cambian: hay que volver a leerlas antes de contratar o activar.

| Opción | Límite gratuito | Datos | Para qué sirve aquí |
|---|---|---|---|
| Reglas (lo construido) | Sin límite | No salen del sistema | Uso diario |
| [Gemini API](https://aistudio.google.com/docs/pricing), nivel gratuito | Varía por modelo y se ve en la cuenta | Google los usa para mejorar sus productos y pide [no enviar información confidencial](https://aistudio.google.com/docs/terms) | Solo pruebas con datos inventados |
| [Groq](https://console.groq.com/docs/rate-limits), plan gratuito | Se ve en la cuenta | Declara que [no guarda las peticiones por defecto](https://console.groq.com/docs/your-data) (por fallos o abuso, hasta 30 días) y [que no entrena con ellas](https://trust.groq.com/faq) | La primera que probaría, con permiso |
| [Mistral](https://help.mistral.ai/en/articles/455206-how-can-i-try-the-api-for-free-with-the-experiment-plan), plan Experiment | Se ve en la cuenta | Puede entrenar con ellos salvo que se [desactive](https://help.mistral.ai/en/articles/455207-can-i-opt-out-of-my-input-or-output-data-being-used-for-training) | Pruebas |
| [OpenRouter](https://openrouter.ai/pricing), modelos `:free` | 20 por minuto y 50 al día sin comprar crédito | Depende de cada proveedor; sin verificar | Pruebas |
| Modelo local con [Ollama](https://docs.ollama.com/capabilities/tool-calling) | Sin límite | No salen del equipo | Privado, pero lento sin tarjeta gráfica; sin medir en el servidor |

## El robot

Se dibuja con three.js, con piezas simples y sin archivo de modelo. Se descarga aparte, solo si el asistente está activo, y se mueve únicamente al abrirlo, preguntar o guardar. Si el equipo pide menos movimiento, se queda quieto; si no puede con 3D, se ve el mismo robot dibujado.
