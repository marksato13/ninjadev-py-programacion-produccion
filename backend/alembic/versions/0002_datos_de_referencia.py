"""datos de referencia: áreas, familias, motivos, horario y valores provisionales

Salen de docs/01-requisitos.md y docs/02-preguntas.md. Lo que depende de la persona cliente
lleva el número de su pregunta. La dotación de cada área no se siembra: preguntas 5, 15 y 16.
"""

import json
from datetime import date, time

import sqlalchemy as sa
from alembic import op

revision = "0002"
down_revision = "0001"
branch_labels = None
depends_on = None

AREAS = [
    ("con", "Concreto"), ("met", "Carp. metálica"), ("mad", "Carp. madera"), ("fib", "Fibra de vidrio"),
    ("pin", "Pintura"), ("imp", "Impresión"), ("ens", "Ensamble"), ("gen", "Generales"),
]
# Pregunta 2.
FAMILIES = [
    ("fibra", "Señal en fibra", ["fib", "imp", "ens", "gen"]),
    ("acp", "Señal en ACP", ["imp", "mad", "ens", "gen"]),
    ("poste", "Poste metálico", ["met", "pin", "gen"]),
    ("grande", "Señal grande", ["met", "fib", "imp", "ens", "gen"]),
    ("concreto", "Concreto", ["con", "gen"]),
]
REASONS = [
    "Falta de material", "Espera de otra área", "Espera de O.P. o información", "Falla o mantenimiento de equipo",
    "Falta de personal", "Otro",
]
SETTINGS = [
    ("horizon_weeks", 4, None, "Semanas que se pueden programar, contando la actual."),
    ("min_piece_minutes", 30, 18, "Por debajo de estos minutos no se parte una actividad."),
    ("overtime_per_person", 150, 5, "Tope propuesto de minutos extra por persona y día."),
    ("compare_with", "original", 19, "Plan con el que se compara: original o vigente."),
    ("measure_with", "avance", 22, "Con qué se mide el cumplimiento: avance o minutos."),
    ("spi_on_track", 0.95, 22, "Cumplimiento desde el que se dice «En plazo»."),
    ("spi_at_risk", 0.9, 22, "Cumplimiento desde el que se dice «En riesgo»."),
]
# RN-09 y pregunta 5: cierre de lunes (0) a sábado (5).
CLOSES = [18, 18, 18, 18, 17, 12]


def upgrade() -> None:
    db = op.get_bind()

    def insert(table: str, **values: object) -> int:
        columns = ", ".join(values)
        marks = ", ".join(f":{name}" for name in values)
        return db.execute(sa.text(f"INSERT INTO {table} ({columns}) VALUES ({marks}) RETURNING id"), values).scalar_one()

    areas = {code: insert("areas", code=code, name=name, position=i) for i, (code, name) in enumerate(AREAS)}
    for i, (code, name, route) in enumerate(FAMILIES):
        family = insert("product_families", code=code, name=name, position=i)
        for step, area in enumerate(route):
            insert("family_steps", family_id=family, area_id=areas[area], position=step)
    for i, name in enumerate(REASONS):
        insert("wait_reasons", name=name, position=i, needs_detail=name == "Otro")
    for key, value, question, description in SETTINGS:
        db.execute(
            sa.text("INSERT INTO settings (key, value, question, description) VALUES (:k, CAST(:v AS jsonb), :q, :d)"),
            {"k": key, "v": json.dumps(value), "q": question, "d": description},
        )
    schedule = insert("work_schedules", valid_from=date(2020, 1, 1))
    for weekday, close in enumerate(CLOSES):
        for start, end in [(8, min(close, 13)), (14, close)]:
            if start < end:
                insert("work_periods", schedule_id=schedule, weekday=weekday, starts=time(start), ends=time(end))


def downgrade() -> None:
    """Sin CASCADE: si ya hay pedidos o plantilla, falla y no borra nada."""
    for table in ["work_periods", "work_schedules", "settings", "wait_reasons", "family_steps", "product_families", "areas"]:
        op.execute(f"DELETE FROM {table}")
