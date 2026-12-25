"""Dos personas a la vez, con transacciones de verdad."""

from concurrent.futures import ThreadPoolExecutor

import pytest
from fastapi.testclient import TestClient
from sqlalchemy import select, text
from sqlalchemy.orm import Session

from app import clock, demo
from app.db import get_db
from app.main import app
from app.modules.nucleo import service as nucleo
from app.modules.planificacion import service as planificacion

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
        demo.seed(session, clock.now(), discard=True)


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


def test_rnf02_si_la_base_rechaza_al_cerrar_no_se_responde_que_se_guardo(real, engine, monkeypatch):
    """Una regla aplazada falla en el COMMIT: la respuesta tiene que ser el error, no un 200."""
    monkeypatch.setattr(planificacion, "set_people", _break_at_commit)
    block = ok(real.get("/plan"))["blocks"][-1]["id"]
    assert real.put(f"/blocks/{block}/people", json={"people": 1}).status_code == 409


def _break_at_commit(db, *_):
    db.execute(text("CREATE TEMP TABLE aplazada (id int PRIMARY KEY DEFERRABLE INITIALLY DEFERRED) ON COMMIT DROP"))
    db.execute(text("INSERT INTO aplazada VALUES (1), (1)"))
    return db.scalar(select(nucleo.Change).order_by(nucleo.Change.id.desc()).limit(1))


def test_rnf04_leer_espera_a_que_termine_un_cambio_a_medias(real, engine):
    """Lo que se lee y su versión son siempre del mismo momento."""
    with ThreadPoolExecutor(1) as pool, Session(engine) as session:
        nucleo.lock(session)
        reading = pool.submit(lambda: ok(real.get("/plan")))
        with pytest.raises(TimeoutError):
            reading.result(timeout=0.7)
        change = nucleo.record(session, None, "prueba", "A medias.").id
        session.commit()
        assert reading.result(timeout=10)["version"] == change


def test_rnf03_quien_pierde_su_cuenta_mientras_espera_ya_no_guarda(real, engine):
    """Dos cuentas de supervisión que se dan de baja a la vez: la segunda orden ya no vale, y siempre queda una."""
    with ThreadPoolExecutor(1) as pool, Session(engine) as session:
        nucleo.lock(session)
        saving = pool.submit(lambda: real.post("/holidays", json={"day": "2026-12-08", "name": "Inventado"}).status_code)
        with pytest.raises(TimeoutError):
            saving.result(timeout=0.7)
        session.execute(text("DELETE FROM sessions"))
        session.commit()
        assert saving.result(timeout=10) == 401
