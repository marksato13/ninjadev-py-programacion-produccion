# Contexto para agentes

Vale para Codex, OpenCode y Claude. Léelo entero antes de tocar nada.

## Qué es

Un sistema para programar la producción de la semana, repartir el trabajo del día y seguir el avance. Quién lo usa y cómo es todavía provisional: está en `docs/02-preguntas.md`.

## Dónde está cada cosa

| Necesitas | Lee |
|---|---|
| Reglas (RN) y funciones (RF) | `docs/01-requisitos.md` |
| Lo que no se sabe todavía | `docs/02-preguntas.md` |
| En qué va y qué sigue | `PLAN.md` |
| Orden de construcción | `docs/03-plan.md` |
| Stack y por qué | `docs/adr/` |
| Pantallas | repositorio privado `ninjasec-programacion-prototipos` ([por qué](docs/prototipos.md)) |
| Decisiones del equipo | `docs/acuerdos/` |
| Ramas y CI | `CONTRIBUTING.md` |
| Cómo ve el avance la persona cliente | `docs/seguimiento-en-ninjatech.md` |

Los requisitos no están validados por la persona cliente. Si la respuesta que falta puede llegar como argumento de la función, sigue con un parámetro y cita la pregunta por su número en «Dudas». Si cambia qué hay que construir, detente y dilo. Nunca la respondas tú ni la fijes como constante. Antes de construir pantallas o datos de un bloque, vale la condición de `docs/03-plan.md`.

## Tu tarea es un issue

El orden de los pasos, cuando usar Context7 y que skill ayuda en cada
tipo de issue estan en
[`docs/como-trabajar-un-issue.md`](docs/como-trabajar-un-issue.md).

- Toca solo los archivos de su lista. Si necesitas otro, dilo en «Dudas» y no lo toques.
- Cumple sus criterios y nada más.
- La lista del issue manda sobre la tabla de abajo, salvo en migraciones, autorización y secretos: eso es siempre de Claude. Si tu issue los incluye, detente y dilo.
- Codex y OpenCode dejan el cambio en su carpeta de trabajo. Claude lo revisa, hace el commit, abre el PR y lo fusiona a `develop`. Nadie despliega.

| Carril | Suele tocar | No toca |
|---|---|---|
| Roxwell | `frontend/`, y los prototipos en su repositorio privado | |
| Codex | `backend/app/motor/` y la prueba de su mismo archivo, `backend/tests/motor/test_<archivo>.py` | `frontend/`, migraciones |
| OpenCode | Casos y pruebas de varios archivos, en `backend/tests/` | El código que prueba |
| Claude | Datos, migraciones, autorización de usuarios, revisión | |

## Motor de programación

`backend/app/motor/` son funciones puras: sin base de datos, red, reloj ni aleatoriedad; la fecha de hoy llega como argumento. Minutos en enteros: al repartir entre personas se redondea hacia arriba, por actividad y una sola vez. Fechas con `datetime.date`.

## Datos que no entran

Audios, transcripciones, archivos de la empresa, nombres de personas de la empresa cliente, DNI, precios y datos del ERP. Las pruebas usan datos inventados. No los pongas tampoco en commits, issues, búsquedas ni consultas a servicios externos; a context7, solo preguntas sobre librerías.

## Convenciones

- Español en documentación, comentarios y commits; inglés en identificadores.
- Python 3.12, tipos en las funciones públicas. Sin dependencias nuevas si el issue no las pide.
- Cada regla comprobada lleva su código en el nombre o la descripción de la prueba, por ejemplo `test_rn02_…`.

## Cómo probar

```bash
cd backend && python -m pytest -q
```

Informa esta prueba como pasó, falló o no se ejecutó y por qué, con la salida real. Sin salida no hay evidencia. Las demás puertas las corre el CI en el PR.
