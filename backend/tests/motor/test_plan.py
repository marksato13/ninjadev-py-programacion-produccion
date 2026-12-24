from datetime import date

import pytest

from app.motor.plan import Block, Line, Moment, Plan, Slot, WorkDay, duration, overdue, timetable, worked_between

MONDAY = date(2030, 4, 1)
TUESDAY = date(2030, 4, 2)
SHIFT = ((480, 780), (840, 1080))


def block(id: str, minutes: int, people: int = 1, **values) -> Block:
    return Block(**{"id": id, "activity": id, "line": "L", "area": "A", "day": MONDAY, "minutes": minutes, "people": people, "seq": 0} | values)


def test_rn09_el_refrigerio_no_cuenta_como_trabajo():
    day = WorkDay(MONDAY, SHIFT)
    assert day.minutes == 540
    assert [day.worked_until(c) for c in (0, 480, 780, 810, 840, 940, 2000)] == [0, 0, 300, 300, 300, 400, 540]


def test_rn01_mas_personas_acortan_por_unidad_y_no_por_lote():
    assert duration(block("a", 100, 3)) == 34
    assert duration(block("a", 100, 3, per_batch=True)) == 100
    assert duration(block("a", 100, 0)) is None


def test_rf17_nadie_hace_dos_cosas_a_la_vez_en_un_area_de_una_persona():
    slots = timetable([block("a", 60), block("b", 30), block("c", 45)], {("A", MONDAY): 1})
    assert slots == {"a": Slot(0, 60), "b": Slot(60, 90), "c": Slot(90, 135)}


def test_rf17_con_dos_personas_se_toma_a_quien_queda_libre_antes():
    slots = timetable([block("a", 60), block("b", 30), block("c", 45)], {("A", MONDAY): 2})
    assert slots["c"] == Slot(30, 75)


def test_rn13_el_horario_ya_vivido_no_se_recalcula():
    slots = timetable([block("a", 60, slot=Slot(100, 160)), block("b", 30)], {("A", MONDAY): 1})
    assert slots == {"a": Slot(100, 160), "b": Slot(0, 30)}


def test_rf09_atrasada_es_la_que_debia_terminar_y_no_esta_completa():
    days = (WorkDay(MONDAY, SHIFT), WorkDay(TUESDAY, SHIFT))
    blocks = (block("hecha", 60), block("a_medias", 60), block("hoy", 60, day=TUESDAY), block("luego", 60, day=TUESDAY, seq=1))
    plan = Plan(days, blocks, {"L": Line(TUESDAY)}, {("A", MONDAY): 1, ("A", TUESDAY): 1}, progress={"hecha": 100, "a_medias": 50})
    assert overdue(plan, Moment(TUESDAY, 480)) == {"a_medias"}
    assert overdue(plan, Moment(TUESDAY, 540)) == {"a_medias", "hoy"}


@pytest.mark.parametrize(("start", "end", "expected"), [
    (Moment(MONDAY, 480), Moment(MONDAY, 540), 60),
    (Moment(MONDAY, 1020), Moment(TUESDAY, 540), 120),
    (Moment(MONDAY, 1200), Moment(TUESDAY, 400), 0),
])
def test_rn04_el_tiempo_muerto_solo_cuenta_minutos_de_turno(start, end, expected):
    assert worked_between([WorkDay(MONDAY, SHIFT), WorkDay(TUESDAY, SHIFT)], start, end) == expected
