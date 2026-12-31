from fastapi import FastAPI

from app import models  # noqa: F401  (las claves foráneas entre módulos necesitan todos los modelos)
from app.api.rutas import ajustes, correo, cuentas, produccion
from app.errors import install

app = FastAPI(title="Programación de producción", version="0.1.0")
for area in (cuentas, produccion, correo, ajustes):
    app.include_router(area.router)
install(app)


@app.get("/health")
def health() -> dict[str, str]:
    return {"status": "ok"}
