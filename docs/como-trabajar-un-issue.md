# Cómo se trabaja un issue aquí

Las reglas de qué se puede y qué no están en [`AGENTS.md`](../AGENTS.md). Este
documento es lo otro: el orden en que se hacen las cosas y qué herramienta
conviene en cada paso. Vale igual para una persona y para un agente.

## 1. Antes de escribir una línea

Lee el issue entero, incluidos **Espera a** y **Archivos**. Si «Espera a»
apunta a algo sin cerrar, el issue no está listo: dilo en el issue y coge otro.
Empezar igualmente produce trabajo que hay que rehacer cuando llegue la
respuesta.

Comprueba que no haya ya una rama o un PR abierto para lo mismo:

```bash
gh pr list --search "<palabra del título>"
```

## 2. Las preguntas sin responder no se responden solas

`docs/02-preguntas.md` tiene preguntas que **solo la persona cliente** puede
contestar. Si lo que te falta es una de ellas:

- ¿Puede entrar como **argumento de una función**? Sigue, con un parámetro, y
  cita la pregunta por su número en el PR.
- ¿Cambia **qué hay que construir**? Párate y dilo. No la respondas tú, y sobre
  todo no la fijes como constante en el código: una constante inventada parece
  una decisión tomada y nadie vuelve a mirarla.

## 3. Context7: solo para librerías

[Context7](https://context7.com) trae documentación actualizada de librerías.
Úsalo cuando dudes de una API, no de memoria: FastAPI, SQLAlchemy, Alembic,
Next.js y Pydantic cambian de firma entre versiones menores y la memoria de un
modelo suele ir meses por detrás.

```
¿Cómo se declara una restricción CHECK en SQLAlchemy 2.0?
¿Qué reemplaza a next lint en Next.js 16?
```

**Nunca** le mandes nada del proyecto: ni requisitos, ni nombres, ni datos del
cliente, ni fragmentos de archivos de la empresa. Es un servicio externo. Solo
preguntas sobre librerías, en abstracto.

## 4. Skills: cuándo ayudan de verdad

| Si el issue es de… | Skill | Para qué |
|---|---|---|
| Prototipos y validación con el cliente | `ninjasec-prototipado` | Elegir el artefacto según la decisión que debe tomar el cliente, no según lo bonito que quede |
| Pantallas y componentes | `impeccable`, `emil-design-eng` | Estados de pulsado, foco, animación y los detalles que se notan sumados |
| HTML, CSS y APIs del navegador | `modern-web-guidance` | Obligatoria antes de tocar frontend: los patrones del navegador cambian rápido |
| Diagramas del modelo o del flujo | `diagramas-arquitectura` | Entidad-relación y vistas por capas en `.drawio` |
| Revisar una interfaz ya hecha | `web-design-guidelines` | Repaso de accesibilidad y usabilidad con la lista de Vercel |

Una skill no decide por ti: te da el método. La decisión del alcance sigue
siendo del issue.

## 5. El motor es código puro

Todo lo que viva en `backend/app/motor/` son funciones puras: **sin base de
datos, sin red, sin reloj y sin aleatoriedad**. La fecha de hoy llega como
argumento.

No es purismo. Es que las reglas de programación de producción solo se pueden
probar si puedes fijar la fecha; con `date.today()` dentro, la misma prueba
pasa hoy y falla el lunes.

## 6. Cada regla del motor tiene su prueba

Las pruebas viven en `backend/tests/motor/`, con el código de la regla en el
nombre y la salida esperada escrita **antes** de implementar. Si escribes la
salida esperada después de ver lo que sale, no estás probando: estás
describiendo.

## 7. Cómo se informa que algo funciona

Tres estados, nunca dos:

| Estado | Cuándo | Cómo se escribe |
|---|---|---|
| ✅ Pasó | Se ejecutó y terminó bien | Con la salida real pegada |
| ❌ Falló | Se ejecutó y terminó mal | Con el error textual |
| ⏭️ No se ejecutó | Faltaba algo, no aplicaba | **Con el motivo** |

«Los tests pasan» sin la salida no es evidencia: es una afirmación. Y una
puerta omitida en silencio se lee como aprobada, que es la forma más común de
que un fallo llegue a `main`.

## 8. Antes de abrir el PR

```bash
cd backend && PYTHONPATH=. pytest -q
gitleaks protect --staged --no-banner --redact
```

El PR cita el issue, lista los criterios de aceptación con su estado y pega la
salida. El merge lo autoriza una persona.

## 9. Lo que nunca entra

Audios, transcripciones, archivos de la empresa, nombres de personas de la
empresa cliente, DNI, precios y datos del ERP. Tampoco en commits, issues,
búsquedas ni consultas a servicios externos. Las pruebas usan datos inventados.

Esto no es una recomendación: es la condición para que el repositorio pueda
ser público algún día.
