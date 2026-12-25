from fastapi import FastAPI

from app import models  # noqa: F401  (las claves foráneas entre módulos necesitan todos los modelos)
from app.api.routes import router
from app.errors import install

app = FastAPI(title="Programación de producción", version="0.1.0")
app.include_router(router)
install(app)


@app.get("/health")
def health() -> dict[str, str]:
    return {"status": "ok"}
