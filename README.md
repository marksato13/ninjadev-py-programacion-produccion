# Programación de producción

Sistema para programar la producción semanal, repartir el trabajo del día siguiente y seguir el avance. Alrededor tiene una web pública de demostración y las áreas de ventas, almacén, compras, calidad, despacho e instalación, mantenimiento y gerencia.

**Estado:** sistema funcional con base de datos, API y pantallas para cada área, sobre datos y marca inventados. La persona cliente todavía no ha aprobado los requisitos, y la ampliación a todas las áreas es una propuesta ([ADR 0003](docs/adr/0003-areas-y-web-publica.md)).

| Para | Lee |
|---|---|
| Qué se va a construir | [Requisitos](docs/01-requisitos.md) |
| Qué falta preguntar | [Preguntas abiertas](docs/02-preguntas.md) |
| Cómo funciona por dentro | [Análisis y diseño](docs/04-analisis-y-diseno.md) y [modelo de datos](docs/05-modelo-de-datos.md) |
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

En otra terminal, la primera vez, llena la base con el ejemplo inventado:

```bash
docker compose exec backend python -m app.cli ejemplo
```

Abre `http://localhost:3030` y entra con `supervision`, `planificacion` u otro cargo (`ventas`, `almacen`, `compras`, `calidad`, `instalaciones`, `mantenimiento`, `gerencia`, `administracion`), contraseña `demo`. Los puertos se cambian con `WEB_PORT` y `API_PORT`.

Para programar y probar cada parte: [servidor](backend/README.md) y [pantallas](frontend/README.md).

## Datos que no entran en este repositorio

Audios, transcripciones, documentos o planos de la empresa, nombres, DNI, firmas, precios y datos del ERP.
Hace falta permiso escrito de la empresa antes de usar sus documentos. Las pruebas usan datos inventados.
