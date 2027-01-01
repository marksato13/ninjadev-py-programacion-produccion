"""Órdenes de administración: no borran una instalación real ni la bloquean."""

import io

import pytest
from sqlalchemy import text
from sqlalchemy.orm import Session

from app import cli, clock, demo, tareas
from app.errors import RuleError


@pytest.fixture
def run(connection, monkeypatch):
    """`main` usa la misma transacción de la prueba, que se descarta al final."""
    monkeypatch.setattr(cli, "engine", lambda: connection)
    monkeypatch.setattr(cli, "Session", lambda bind: Session(bind, join_transaction_mode="create_savepoint"))
    return cli.main


def test_el_ejemplo_no_entra_en_una_base_con_cuentas_propias(run, sql, capsys):
    sql("DELETE FROM settings WHERE key = 'demo'")
    assert run(["ejemplo"]) == 1
    assert "cuentas propias" in capsys.readouterr().err


def test_el_ejemplo_no_borra_la_plantilla_de_una_base_sin_pedidos(connection, sql):
    sql(f"TRUNCATE {demo.CLEARED} RESTART IDENTITY")
    sql("DELETE FROM settings WHERE key = 'demo'")
    sql("INSERT INTO area_staffing (area_id, people, valid_from) SELECT id, 3, '2026-11-30' FROM areas WHERE code = 'pin'")
    with Session(connection, join_transaction_mode="create_savepoint") as session, pytest.raises(RuleError):
        demo.seed(session, clock.now())
    assert connection.execute(text("SELECT count(*) FROM area_staffing")).scalar() == 1


def test_la_contrasena_se_pide_sin_tener_la_base_abierta(monkeypatch):
    def closed():
        raise AssertionError("La base se abrió antes de tener la contraseña")

    monkeypatch.setattr(cli, "engine", closed)
    monkeypatch.setattr("sys.stdin", io.StringIO("corta\n"))
    assert cli.main(["usuario", "ana", "Ana", "supervision"]) == 1


def test_recien_instalado_las_tareas_no_escriben_y_el_ejemplo_entra(run, connection, sql):
    sql(f"TRUNCATE {demo.CLEARED} RESTART IDENTITY")
    sql("DELETE FROM settings WHERE key = 'demo'")
    sql("DELETE FROM users")
    with Session(connection, join_transaction_mode="create_savepoint") as session:
        assert tareas.tick(session, clock.now()) == []
    assert run(["ejemplo"]) == 0
