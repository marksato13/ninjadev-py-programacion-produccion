# Programación de producción

Sistema para programar la producción semanal, repartir el trabajo del día siguiente y seguir el avance.

**Estado:** levantamiento, borrador 1, sin validar. El código es solo el arranque técnico.

| Para | Lee |
|---|---|
| Qué se va a construir | [Requisitos](docs/01-requisitos.md) |
| Qué falta preguntar | [Preguntas abiertas](docs/02-preguntas.md) |
| Con qué y por qué | [ADR 0001: stack](docs/adr/0001-stack.md) |
| En qué va y qué sigue | [Plan del proyecto](PLAN.md) |
| En qué orden | [Plan por bloques](docs/03-plan.md) |
| Cómo se verán las pantallas | [Wireframes](https://github.com/marksato13/ninjasec-programacion-prototipos/blob/main/docs/prototipos/README.md) · repositorio privado ([por qué](docs/prototipos.md)) |
| Cómo trabajamos | [Ramas, issues y CI](CONTRIBUTING.md) |
| Qué acordó el equipo | [Acuerdos](docs/acuerdos/README.md) |

La metodología y las plantillas no se repiten aquí: están en la sección **Ninja Dev** de la plataforma.
El estado y la aprobación de los requisitos se llevan en el proyecto de la plataforma, pestaña **Requisitos**.

## Arrancar

Requiere Docker. Copia `.env.example` a `.env` y pon una contraseña propia.

```bash
docker compose up --build
```

La API responde en `http://127.0.0.1:8030/health`.

Pruebas, con las dependencias de `backend/requirements-dev.txt` instaladas:

```bash
cd backend && python -m pytest -q
```

## Datos que no entran en este repositorio

Audios, transcripciones, documentos o planos de la empresa, nombres, DNI, firmas, precios y datos del ERP.
Hace falta permiso escrito de la empresa antes de usar sus documentos. Las pruebas usan datos inventados.
