"""La API trabaja con una cuenta que no puede cambiar la estructura ni tocar el registro."""

import os

import pytest
from sqlalchemy import make_url, text
from sqlalchemy.exc import ProgrammingError
from sqlalchemy.orm import Session

from app import cli, db, demo, permisos

ROWS = {"SELECT", "INSERT", "UPDATE", "DELETE"}


@pytest.fixture
def limited(connection):
    role = permisos.grant(connection, "clave-inventada")
    connection.execute(text(f'SET LOCAL ROLE "{role}"'))
    return connection


@pytest.mark.parametrize("query", [
    "TRUNCATE change_rows", "UPDATE changes SET summary = 'otro'", "DELETE FROM change_rows", "UPDATE alembic_version SET version_num = 'x'",
    "CREATE TABLE public.extra (id int)", "ALTER TABLE users ADD COLUMN extra int", "DROP TABLE users", "ALTER TABLE changes DISABLE TRIGGER ALL",
    "CREATE ROLE otra", "CREATE TEMP TABLE extra (id int)", "SELECT pg_read_file('/etc/passwd')", "COPY users TO PROGRAM 'cat'",
])
def test_rnf03_la_cuenta_de_la_api_no_puede(limited, query):
    with pytest.raises(ProgrammingError) as error, limited.begin_nested():
        limited.execute(text(query))
    assert error.value.orig.sqlstate == "42501"


def test_rnf03_cada_tabla_tiene_los_permisos_justos(limited):
    """Una tabla nueva entra sola con permisos de filas; aquí se ve si alguna se sale."""
    found: dict[str, set[str]] = {}
    for table, privilege in limited.execute(text(
        "SELECT c.relname, p.name FROM pg_class c, unnest(ARRAY['SELECT','INSERT','UPDATE','DELETE','TRUNCATE','REFERENCES','TRIGGER']) AS p(name) "
        "WHERE c.relnamespace = 'public'::regnamespace AND c.relkind IN ('r', 'p', 'v') AND has_table_privilege(c.oid, p.name)"
    )):
        found.setdefault(table, set()).add(privilege)
    assert {t: found.pop(t) for t in ("changes", "change_rows", "alembic_version")} == {
        "changes": {"SELECT", "INSERT"}, "change_rows": {"SELECT", "INSERT"}, "alembic_version": {"SELECT"},
    }
    assert len(found) > 50 and all(privileges == ROWS for privileges in found.values())


def test_rnf03_lo_que_guarda_sigue_quedando_anotado(limited):
    before = limited.execute(text("SELECT count(*) FROM change_rows")).scalar_one()
    limited.execute(text("INSERT INTO holidays (day, name) VALUES ('2030-01-01', 'inventado')"))
    assert limited.execute(text("SELECT count(*) FROM change_rows")).scalar_one() == before + 1


def test_rnf03_repetirlo_quita_lo_que_tuviera_de_mas(connection):
    role = permisos.grant(connection, "clave-inventada")
    connection.execute(text(f'ALTER ROLE "{role}" CREATEDB SUPERUSER; GRANT ALL ON ALL TABLES IN SCHEMA public TO "{role}"'))
    permisos.grant(connection, "clave-inventada")
    assert connection.execute(text("SELECT rolsuper OR rolcreatedb FROM pg_roles WHERE rolname = :r"), {"r": role}).scalar_one() is False
    assert connection.execute(text("SELECT has_table_privilege(:r, 'changes', 'TRUNCATE')"), {"r": role}).scalar_one() is False


def test_el_ejemplo_no_se_restaura_con_la_cuenta_de_la_api(limited, monkeypatch, capsys, sup):
    assert sup.get("/plan").json()["resettable"] is False
    answer = sup.post("/demo/reset")
    assert answer.status_code == 409 and "cuenta de administración" in answer.json()["detail"]
    monkeypatch.setattr(cli, "engine", lambda: limited)
    monkeypatch.setattr(cli, "Session", lambda bind: Session(bind, join_transaction_mode="create_savepoint"))
    assert cli.main(["ejemplo"]) == 1
    assert "cuenta de administración" in capsys.readouterr().err


def test_con_la_cuenta_de_administracion_el_ejemplo_si_se_restaura(connection):
    with Session(connection, join_transaction_mode="create_savepoint") as session:
        assert demo.resettable(session)


def test_la_clave_se_conserva_y_la_direccion_sale_del_archivo(tmp_path, monkeypatch):
    file = tmp_path / "base"
    first = permisos.kept_password(file)
    assert len(first) > 40 and first != permisos.kept_password(file)
    file.write_text(f"postgresql://x_app:{first}@servidor:5432/x\n", encoding="utf-8")
    assert permisos.kept_password(file) == first
    monkeypatch.setitem(os.environ, "DATABASE_URL_FILE", str(file))
    monkeypatch.delenv("DATABASE_URL", raising=False)
    assert make_url(db.database_url()).username == "x_app"
