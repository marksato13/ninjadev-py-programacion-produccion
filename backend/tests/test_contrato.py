"""El contrato del que salen los tipos del frontend."""

import json
from pathlib import Path

from app.main import app

CONTRACT = Path(__file__).parents[1] / "openapi.json"


def test_el_contrato_guardado_es_el_del_servidor():
    assert json.loads(CONTRACT.read_text(encoding="utf-8")) == app.openapi(), "Regenera con: python -m app.contrato"


def test_sin_base_conectada_el_servidor_arranca_y_lo_dice(monkeypatch):
    from fastapi.testclient import TestClient

    from app.db import engine

    monkeypatch.delenv("DATABASE_URL", raising=False)
    engine.cache_clear()
    client = TestClient(app)
    assert client.get("/health").json() == {"status": "ok"}
    response = client.get("/plan/version")
    assert response.status_code == 503 and "base de datos" in response.json()["detail"]
