from collections.abc import Awaitable, Callable

from fastapi import FastAPI, Request, Response
from fastapi.responses import JSONResponse

from app import models  # noqa: F401  (las claves foráneas entre módulos necesitan todos los modelos)
from app.api.rutas import ajustes, almacen, calidad, compras, correo, cuentas, despacho, gerencia, mantenimiento, produccion, ventas, web
from app.errors import install

app = FastAPI(title="Programación de producción", version="0.1.0")
for area in (cuentas, produccion, correo, ajustes, ventas, almacen, compras, calidad, despacho, mantenimiento, gerencia, web):
    app.include_router(area.router)
install(app)


@app.middleware("http")
async def own_site(request: Request, follow: Callable[[Request], Awaitable[Response]]) -> Response:
    """Otra web no puede dar órdenes con la sesión abierta aquí. La cookie ya no viaja desde fuera: esto no depende de ella.

    El navegador dice de dónde sale cada petición y una página no puede cambiarlo. Nuestra web llama sin esa cabecera."""
    if request.method not in ("GET", "HEAD", "OPTIONS") and request.headers.get("sec-fetch-site", "none") not in ("same-origin", "none"):
        return JSONResponse({"detail": "Esa orden llegó desde otra página. No se guardó nada.", "errors": []}, 403)
    return await follow(request)


@app.get("/health")
def health() -> dict[str, str]:
    return {"status": "ok"}
