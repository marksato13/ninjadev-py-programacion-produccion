from datetime import date

import pytest

from app.motor.indicadores import Limits, overloads, planned_share, rate, score, status
from app.motor.plan import Block, Line, Moment, Plan, Slot, WorkDay, timetable

MONDAY, TUESDAY = date(2030, 4, 1), date(2030, 4, 2)
SHIFT = ((480, 780), (840, 1080))
LIMITS = Limits(0.95, 0.85)


def block(id: str, minutes: int = 100, people: int = 1, **values) -> Block:
    return Block(**{"id": id, "activity": id, "line": "L", "area": "A", "day": MONDAY, "minutes": minutes, "people": people, "seq": 0} | values)


def plan(*blocks: Block, commercial: date = TUESDAY, **values) -> Plan:
    days = (WorkDay(MONDAY, SHIFT), WorkDay(TUESDAY, SHIFT))
    return Plan(days=days, blocks=blocks, lines={"L": Line(commercial)}, people={("A", MONDAY): 1, ("A", TUESDAY): 1}, **values)


def test_rf16_lo_que_tocaba_crece_con_el_turno():
    at = Moment(MONDAY, 0)
    assert [planned_share(Slot(100, 200), MONDAY, at, w) for w in (0, 100, 150, 200, 500)] == [0, 0, 0.5, 1, 1]
    assert planned_share(Slot(0, 10), TUESDAY, at, 540) == 0
    assert planned_share(Slot(0, 10), MONDAY, Moment(TUESDAY, 0), 0) == 1


def test_rf16_el_cumplimiento_compara_lo_hecho_con_lo_que_tocaba():
    p = plan(block("a"), block("b"), progress={"a": 50})
    found = score(p, p.blocks, timetable(p.blocks, p.people), Moment(MONDAY, 580), lambda b: True)
    assert (found.total, found.planned, found.earned, found.spi, found.done, found.due) == (200, 100, 50, 0.5, 0.25, 0.5)
    early = score(p, p.blocks, timetable(p.blocks, p.people), Moment(MONDAY, 400), lambda b: b.id == "b")
    assert early.spi is None


def test_rn01_los_minutos_reales_cuentan_por_persona_salvo_por_lote_y_sin_pasarse():
    p = plan(block("a", 100, 2), block("b", 100, 2, per_batch=True), block("c", 100))
    found = score(p, p.blocks, timetable(p.blocks, p.people), Moment(TUESDAY, 0), lambda b: True, {"a": 30, "b": 30, "c": 500})
    assert found.earned == 60 + 30 + 100


def test_rn09_la_sobrecarga_descuenta_las_horas_extra_y_olvida_lo_pasado():
    p = plan(block("a", 700), block("b", 600, day=TUESDAY), overtime={("A", TUESDAY): 20})
    assert overloads(p, MONDAY) == {("A", MONDAY): 160, ("A", TUESDAY): 40}
    assert overloads(p, TUESDAY) == {("A", TUESDAY): 40}


def test_rf09_el_estado_dice_primero_lo_mas_grave():
    late = plan(block("a", day=TUESDAY), commercial=MONDAY, waiting=frozenset("a"))
    assert status(late, "L", 1, {}, LIMITS) == "No llega a su fecha"
    fine = plan(block("a"), waiting=frozenset("a"))
    assert status(fine, "L", 1, {("A", MONDAY): 5}, LIMITS) == "En espera"
    assert status(plan(block("a")), "L", 1, {("A", MONDAY): 5}, LIMITS) == "No cabe"
    assert status(plan(), "L", None, {}, LIMITS) == "Sin iniciar"


@pytest.mark.parametrize(("spi", "text"), [(None, "Sin iniciar"), (0.95, "En plazo"), (0.85, "En riesgo"), (0.84, "Atrasado")])
def test_rf09_limites(spi, text):
    assert rate(spi, LIMITS) == text
