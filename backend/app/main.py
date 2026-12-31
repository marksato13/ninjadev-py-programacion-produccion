from fastapi import FastAPI

from app import models  # noqa: F401  (las claves foráneas entre módulos necesitan todos los modelos)
from app.api.rutas import ajustes, almacen, calidad, compras, correo, cuentas, despacho, gerencia, mantenimiento, produccion, ventas, web
from app.errors import install

app = FastAPI(title="Programación de producción", version="0.1.0")
for area in (cuentas, produccion, correo, ajustes, ventas, almacen, compras, calidad, despacho, mantenimiento, gerencia, web):
    app.include_router(area.router)
install(app)


@app.get("/health")
def health() -> dict[str, str]:
    return {"status": "ok"}
