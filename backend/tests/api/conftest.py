"""Pruebas contra PostgreSQL de verdad. Cada una deja la base como la encontró."""

import os
from datetime import datetime
from pathlib import Path

import pytest
from alembic import command
from alembic.config import Config
from fastapi.testclient import TestClient
from sqlalchemy import create_engine, text
from sqlalchemy.orm import Session

from app import clock, demo
from app.db import get_db
from app.main import app
from app.modules.cuentas import service as cuentas
from app.modules.ventas import service as ventas

URL = os.environ.get("TEST_DATABASE_URL", "")
NOW = "2026-12-01T15:40"
TOMORROW = "2026-12-02"


@pytest.fixture(scope="session")
def engine():
    if not URL:
        if os.environ.get("CI"):
            pytest.fail("Falta TEST_DATABASE_URL en el CI")
        pytest.skip("No se ejecutó: falta TEST_DATABASE_URL (mira backend/README.md)")
    if "pruebas" not in URL.rsplit("/", 1)[-1]:
        pytest.fail("TEST_DATABASE_URL se borra entera en cada ejecución: el nombre de esa base debe llevar «pruebas»")
    os.environ["APP_NOW"] = NOW
    db = create_engine(URL.replace("postgresql://", "postgresql+psycopg://", 1), connect_args={"options": "-c timezone=UTC"})
    config = Config(Path(__file__).parents[2] / "alembic.ini")
    with db.begin() as connection:
        connection.execute(text("DROP SCHEMA public CASCADE; CREATE SCHEMA public"))
        config.attributes["connection"] = connection
        command.upgrade(config, "head")
    with Session(db) as session, session.begin():
        demo.seed(session, clock.now())
        for role in cuentas.roles(session):
            cuentas.save_user(session, role.code, role.code.title(), role.code, "demo")
    yield db
    db.dispose()


@pytest.fixture
def connection(engine):
    with engine.connect() as connection:
        outer = connection.begin()
        yield connection
        outer.rollback()


@pytest.fixture
def client(connection):
    """Cada petición es su transacción, pero dentro de otra que se descarta al final."""
    def db():
        with Session(connection, join_transaction_mode="create_savepoint") as session, session.begin():
            yield session

    app.dependency_overrides[get_db] = db
    cuentas.limiter = cuentas.Limiter()
    ventas.senders.clear()
    yield TestClient(app, raise_server_exceptions=False)
    app.dependency_overrides.clear()


def enter(client: TestClient, user: str) -> TestClient:
    other = TestClient(app, raise_server_exceptions=False)
    token = client.post("/session", json={"user": user, "password": "demo"}).json()["token"]
    other.cookies.set("sesion", token)
    return other


@pytest.fixture
def sup(client):
    return enter(client, "supervision")


@pytest.fixture
def pla(client):
    return enter(client, "planificacion")


@pytest.fixture
def as_role(client):
    """La sesión de un cargo cualquiera, por su código."""
    return lambda role: enter(client, role)


@pytest.fixture
def sql(connection):
    return lambda query, **values: connection.execute(text(query), values)


@pytest.fixture
def now() -> datetime:
    return clock.now()


def ok(response, status=200):
    assert response.status_code == status, response.text
    return response.json()


def find(plan, line, name):
    return next(b for b in plan["blocks"] if b["line"] == line and b["name"] == name)
