"""Dos personas a la vez, con transacciones de verdad."""

from concurrent.futures import ThreadPoolExecutor

import pytest
from fastapi.testclient import TestClient
from sqlalchemy import text
from sqlalchemy.orm import Session

from app import clock, demo
from app.db import get_db
from app.main import app
from app.modules.nucleo import service as nucleo

from .conftest import enter, ok


@pytest.fixture
def real(engine):
    def db():
        with Session(engine) as session, session.begin():
            yield session

    app.dependency_overrides[get_db] = db
    yield enter(TestClient(app), "supervision")
    app.dependency_overrides.clear()
    with Session(engine) as session, session.begin():
        nucleo.lock(session)
        demo.seed(session, clock.now())


def test_rf14_dos_entregas_a_la_vez_no_pasan_de_lo_pedido(real):
    """Faltan 40: de seis entregas de 10 a la vez, entran cuatro."""
    with ThreadPoolExecutor(6) as pool:
        codes = list(pool.map(lambda _: real.post("/lines/OPP-0198/deliveries", json={"quantity": 10}).status_code, range(6)))
    assert sorted(codes) == [201] * 4 + [409] * 2
    assert next(l for l in ok(real.get("/plan"))["lines"] if l["code"] == "OPP-0198")["status"] == "entregado"


def test_rnf04_de_dos_reprogramaciones_sobre_lo_mismo_solo_entra_una(real, engine):
    version = ok(real.get("/plan/version"))["version"]
    data = {"line": "OPP-0208", "day": "2026-12-02", "clock": 480, "overtime_per_person": 0, "mode": "primero", "reason": "x", "version": version}
    with ThreadPoolExecutor(2) as pool:
        codes = list(pool.map(lambda _: real.post("/reschedule", json=data).status_code, range(2)))
    assert sorted(codes) == [201, 409]
    with engine.connect() as connection:
        assert connection.execute(text("SELECT count(*) FROM reschedules")).scalar_one() == 1
