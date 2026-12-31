"""Lo que garantiza la base por sí sola, aunque falle la aplicación."""

from pathlib import Path

import pytest
from alembic import command
from alembic.config import Config
from sqlalchemy import text
from sqlalchemy.exc import DatabaseError, IntegrityError

from app import demo


def config(connection) -> Config:
    result = Config(Path(__file__).parents[2] / "alembic.ini")
    result.attributes["connection"] = connection
    return result


def test_la_migracion_baja_entera_y_los_modelos_coinciden_con_ella(engine):
    with engine.connect() as connection:
        outer = connection.begin()
        command.check(config(connection))
        with pytest.raises(IntegrityError), connection.begin_nested():
            command.downgrade(config(connection), "0001")
        assert connection.execute(text("SELECT count(*) FROM order_lines")).scalar_one() > 0
        connection.execute(text(f"TRUNCATE {demo.CLEARED}"))
        # Con cuentas de otros cargos tampoco baja: antes hay que decidir qué hacer con ellas.
        with pytest.raises(IntegrityError), connection.begin_nested():
            command.downgrade(config(connection), "0005")
        connection.execute(text("DELETE FROM users WHERE role NOT IN ('supervision', 'planificacion')"))
        command.downgrade(config(connection), "base")
        left = connection.execute(text(
            "SELECT relname FROM pg_class WHERE relnamespace = 'public'::regnamespace AND relkind = 'r' "
            "UNION SELECT proname FROM pg_proc WHERE pronamespace = 'public'::regnamespace"
        )).scalars().all()
        assert left == ["alembic_version"]
        outer.rollback()


@pytest.mark.parametrize(("rule", "query"), [
    ("ck_order_lines_status", "UPDATE order_lines SET status = 'cancelado'"),
    ("ck_order_lines_quantity", "UPDATE order_lines SET quantity = 0"),
    ("uq_customer_orders_number", "UPDATE customer_orders SET number = 'PV-0407'"),
    ("ck_customer_orders_priority", "UPDATE customer_orders SET priority = 'urgente'"),
    ("ck_activities_kind", "UPDATE activities SET kind = 'otro'"),
    ("ck_blocks_minutes", "UPDATE blocks SET minutes = 0"),
    ("ck_blocks_slot", "UPDATE blocks SET slot_start = 10"),
    ("ck_progress_pct", "UPDATE progress SET pct = 101"),
    ("uq_waits_open", "INSERT INTO waits (block_id, reason_id, opened_at, expected_on) SELECT block_id, 1, now(), now() FROM waits"),
    ("uq_area_staffing_area_id_valid_from", "INSERT INTO area_staffing (area_id, people, valid_from) SELECT area_id, 9, valid_from FROM area_staffing"),
    ("delivered_quantity", "INSERT INTO deliveries (line_id, delivered_on, quantity) SELECT line_id, now(), 41 FROM deliveries"),
])
def test_la_base_rechaza_datos_que_rompen_una_regla(sql, rule, query):
    with pytest.raises(IntegrityError) as error:
        sql(query)
    assert error.value.orig.diag.constraint_name == rule


def test_rn01_la_base_no_deja_perder_ni_inventar_trabajo(sql):
    sql("UPDATE blocks SET minutes = minutes + 1 WHERE id = 1")
    with pytest.raises(IntegrityError, match="minutos programados"):
        sql("SET CONSTRAINTS ALL IMMEDIATE")


def test_rn01_por_lote_el_total_no_depende_de_la_cantidad(sql):
    """OPP-0202 tiene impresión por lote y el resto por unidad."""
    line = sql("SELECT id FROM order_lines WHERE code = 'OPP-0202'").scalar_one()
    totals = (
        "SELECT a.kind, sum(round(a.minutes * CASE a.kind WHEN 'por_unidad' THEN coalesce(a.units, l.quantity) ELSE 1 END)) "
        "FROM activities a JOIN order_lines l ON l.id = a.line_id WHERE l.id = :line GROUP BY 1"
    )
    before = dict(sql(totals, line=line).all())
    sql("UPDATE order_lines SET quantity = quantity * 2 WHERE id = :line", line=line)
    after = dict(sql(totals, line=line).all())
    assert after["por_lote"] == before["por_lote"]
    assert after["por_unidad"] == before["por_unidad"] * 2


def test_rnf03_un_cambio_hecho_por_fuera_tambien_queda_anotado(sql):
    sql("SELECT set_config('app.change_id', '', true)")
    sql("UPDATE order_lines SET product = 'Otro' WHERE code = 'OPP-0201'")
    row = sql("SELECT change_id, op, old->>'product', new->>'product' FROM change_rows ORDER BY id DESC LIMIT 1").one()
    assert tuple(row) == (None, "UPDATE", "Señal en fibra 60 × 60 cm", "Otro")


@pytest.mark.parametrize("query", ["DELETE FROM change_rows", "UPDATE changes SET who = 'x'"])
def test_rnf03_el_registro_no_se_puede_reescribir(sql, query):
    with pytest.raises(DatabaseError, match="no se modifica"):
        sql(query)
