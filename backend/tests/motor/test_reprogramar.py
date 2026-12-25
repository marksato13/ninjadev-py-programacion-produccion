import random
from collections import Counter
from dataclasses import replace
from datetime import date, timedelta

import pytest

from app.motor.plan import Block, Line, Moment, Plan, WorkDay, overdue, timetable
from app.motor.reprogramar import Request, fit_new, reschedule

MONDAY = date(2030, 4, 1)
SHIFT = ((480, 780), (840, 1080))
DAYS = tuple(WorkDay(MONDAY + timedelta(days=n), SHIFT) for n in range(12))
D = [d.day for d in DAYS]
NOW = Moment(D[0], 900)
START = Moment(D[1], 480)


def block(id: str, line: str, area: str, day: int, minutes: int, seq: int = 0, people: int = 1, **values) -> Block:
    return Block(id, id, line, area, D[day], minutes, people, seq, **values)


def make(blocks, *, people=1, high=(), **values) -> Plan:
    areas = {b.area for b in blocks} | {"A", "B"}
    return Plan(
        DAYS, tuple(blocks), {b.line: Line(D[5], b.line in high) for b in blocks},
        {(a, d): people for a in areas for d in D}, **values,
    )


def ask(line: str, mode="primero", start=START, overtime=0) -> Request:
    return Request(line, start, mode, overtime, 30)


def days_of(sim, line):
    return {b.activity: b.day for b in sim.blocks if b.line == line}


def work(blocks):
    total = Counter()
    for b in blocks:
        total[b.activity] += b.minutes
    return total


def load(blocks):
    total = Counter()
    for b in blocks:
        total[b.area, b.day] += b.minutes
    return total


def test_rn05_el_urgente_entra_y_los_demas_ceden_sitio():
    plan = make([block("x", "X", "A", 1, 540), block("u", "U", "A", 3, 540)])
    sim = reschedule(plan, ask("U"), NOW)
    assert days_of(sim, "U") == {"u": D[1]}
    assert days_of(sim, "X") == {"x": D[2]}
    assert {m.block.id for m in sim.moves} == {"u", "x"}


def test_rn05_con_horas_extra_los_demas_no_se_corren():
    plan = make([block("x", "X", "A", 1, 540), block("u", "U", "A", 3, 120)])
    sim = reschedule(plan, ask("U", "extra", overtime=150), NOW)
    assert days_of(sim, "X") == {"x": D[1]}
    assert sim.added_overtime == 120 and sim.overtime == {("A", D[1]): 120}


def test_rf05_correr_la_fecha_no_le_quita_sitio_a_nadie():
    plan = make([block("x", "X", "A", 1, 540), block("u", "U", "A", 1, 300)])
    sim = reschedule(plan, ask("U", "fecha"), NOW)
    assert days_of(sim, "X") == {"x": D[1]}
    assert days_of(sim, "U") == {"u": D[2]}


def test_rn11_la_prioridad_alta_va_antes_que_las_demas():
    blocks = [block("n", "N", "A", 1, 540), block("h", "H", "A", 1, 540), block("u", "U", "A", 2, 540)]
    sim = reschedule(make(blocks, high={"H"}), ask("U"), NOW)
    assert (days_of(sim, "U")["u"], days_of(sim, "H")["h"], days_of(sim, "N")["n"]) == (D[1], D[2], D[3])


def test_rn13_de_una_actividad_parcial_solo_se_programa_lo_que_falta():
    plan = make([block("a", "X", "A", 0, 400)], progress={"a": 25})
    sim = reschedule(plan, ask("X"), Moment(D[0], 1080))
    assert sorted((b.day, b.minutes) for b in sim.blocks) == [(D[0], 100), (D[1], 300)]
    assert sim.progress == {"a": 100}, "lo hecho queda como terminado"
    assert sim.pending == 300


def test_rn13_lo_anterior_a_la_hora_elegida_se_queda():
    plan = make([block("a", "X", "A", 1, 540), block("u", "U", "A", 2, 200)])
    sim = reschedule(plan, ask("U", start=Moment(D[1], 780)), NOW)
    kept = next(b for b in sim.blocks if b.id == "a")
    assert (kept.day, kept.minutes) == (D[1], 300)
    assert load(sim.blocks)["A", D[1]] <= 540


def test_rn04_lo_que_esta_en_espera_no_se_mueve_solo():
    plan = make([block("w", "U", "A", 2, 100), block("u", "U", "A", 3, 100, seq=1)], waiting=frozenset({"w"}))
    sim = reschedule(plan, ask("U"), NOW)
    assert days_of(sim, "U") == {"w": D[2], "u": D[3]}


def test_rn03_al_adelantar_cada_paso_espera_al_anterior_en_el_turno():
    plan = make([block("1", "U", "A", 4, 400), block("2", "U", "B", 5, 300, seq=1)])
    sim = reschedule(plan, ask("U"), NOW)
    parts = [(b.day, b.minutes) for b in sim.blocks if b.activity == "2"]
    assert parts == [(D[1], 140), (D[2], 160)]


def test_rn02_un_lote_que_cabe_en_un_turno_no_se_parte():
    plan = make([block("x", "X", "A", 1, 400, per_batch=True)], progress={})
    placed, left = fit_new(plan, [block("n", "N", "A", 0, 300, per_batch=True)], START, 30)
    assert [(b.day, b.minutes) for b in placed] == [(D[2], 300)] and left == 0


def test_rn07_lo_que_no_cabe_se_dice_y_no_se_pierde():
    plan = make([block("x", "X", "A", 1, 60)])
    placed, left = fit_new(plan, [block("n", "N", "A", 0, 540 * 20)], START, 30)
    assert left == 540 * 20 - sum(b.minutes for b in placed) > 0


def test_rn11_un_pedido_nuevo_no_mueve_a_nadie_ni_pasa_la_capacidad():
    plan = make([block("x", "X", "A", 1, 500), block("y", "Y", "A", 2, 540)])
    placed, left = fit_new(plan, [block("n", "N", "A", 0, 200)], START, 30)
    assert [(b.id, b.day, b.minutes) for b in placed] == [("n", D[1], 40), ("n.2", D[3], 160)] and left == 0


def test_rn09_un_dia_sin_turno_no_recibe_trabajo_ni_horas_extra():
    holiday = tuple(WorkDay(d.day, () if d.day == D[1] else SHIFT) for d in DAYS)
    plan = replace(make([block("u", "U", "A", 3, 300)]), days=holiday)
    sim = reschedule(plan, ask("U", "extra", start=Moment(D[1], 480), overtime=150), NOW)
    assert days_of(sim, "U") == {"u": D[2]}


def test_rf05_una_orden_o_una_fecha_desconocidas_se_rechazan():
    plan = make([block("a", "X", "A", 1, 60)])
    with pytest.raises(ValueError, match="No existe"):
        reschedule(plan, ask("Z"), NOW)
    with pytest.raises(ValueError, match="fuera"):
        reschedule(plan, ask("X", start=Moment(date(2031, 1, 1), 480)), NOW)


@pytest.mark.parametrize("seed", range(60))
def test_rn13_en_cualquier_programa_se_conserva_el_trabajo_y_lo_pasado(seed):
    """Programas al azar con semilla fija: ninguna reprogramación crea, pierde ni reescribe trabajo."""
    rng = random.Random(seed)
    blocks, progress = [], {}
    for line in range(6):
        day = 0
        for seq in range(rng.randint(1, 4)):
            id = f"{line}-{seq}"
            day = min(6, day + rng.randint(0, 2))
            blocks.append(block(id, f"L{line}", rng.choice("ABC"), day, rng.randint(1, 700), seq, rng.randint(1, 2), per_batch=rng.random() < 0.2))
            if day == 0:
                progress[id] = rng.choice([0, 25, 50, 75, 100])
    waiting = frozenset(b.id for b in blocks if rng.random() < 0.1 and progress.get(b.id, 0) < 100)
    plan = make(blocks, people=2, high={"L1"}, progress=progress, waiting=waiting)
    before = timetable(plan.blocks, plan.people)
    start = Moment(D[rng.randint(1, 4)], rng.choice([480, 600, 840, 1000]))
    late = {b.activity for b in blocks if b.id in overdue(plan, NOW)}
    for mode in ("primero", "extra", "fecha"):
        sim = reschedule(plan, ask(f"L{rng.randrange(6)}", mode, start, 120), NOW)
        assert sum(work(sim.blocks).values()) + sim.unplaced == sum(b.minutes for b in blocks)
        assert len({b.id for b in sim.blocks}) == len(sim.blocks)
        assert all(b.minutes > 0 for b in sim.blocks)
        after = timetable(sim.blocks, plan.people)
        for b in sim.blocks:
            if b.day == D[0] and b.id in before:
                assert after[b.id] == before[b.id], "el horario de hoy no cambia"
            if b.id in waiting:
                assert b == next(x for x in blocks if x.id == b.id) or b.slot
        earlier = lambda bs: work(b for b in bs if b.day < start.day and b.activity not in late)  # noqa: E731
        assert earlier(sim.blocks) == earlier(blocks)
        # Solo puede pasar la capacidad quien ya la pasaba con lo que no se mueve.
        fixed = load(b for b in sim.blocks if b.id in waiting or b.slot or b.day == start.day)
        for (area, day), minutes in load(sim.blocks).items():
            if day >= start.day:
                assert minutes <= max(1080 + sim.overtime.get((area, day), 0), fixed[area, day])


def test_rn01_un_lote_que_no_cabe_el_sabado_espera_al_lunes_entero():
    short = tuple(replace(d, periods=((480, 720),)) if n == 1 else d for n, d in enumerate(DAYS))
    plan = replace(make([block("x", "X", "B", 1, 10)]), days=short)
    placed, left = fit_new(plan, [block("n", "N", "A", 0, 300, per_batch=True)], START, 30)
    assert left == 0 and [(b.day, b.minutes) for b in placed] == [(D[2], 300)]


def test_rn12_lo_entregado_no_vuelve_al_programa_aunque_falte_anotar_su_avance():
    plan = make([block("d", "D", "A", 0, 300), block("u", "U", "A", 3, 300)], progress={"d": 50})
    assert overdue(plan, Moment(D[1], 480)) == {"d"}
    plan = replace(plan, lines={**plan.lines, "D": replace(plan.lines["D"], delivered=True)})
    assert overdue(plan, Moment(D[1], 480)) == set()
    sim = reschedule(plan, ask("U", start=Moment(D[2], 480)), Moment(D[1], 480))
    assert days_of(sim, "D") == {"d": D[0]} and {m.block.id for m in sim.moves} == {"u"}


def test_rn09_lo_que_quedo_en_un_feriado_se_mueve_aunque_se_empiece_despues():
    plan = make([block("x", "X", "A", 2, 300), block("u", "U", "B", 4, 60)])
    plan = replace(plan, days=tuple(WorkDay(d.day, ()) if d.day == D[2] else d for d in DAYS))
    sim = reschedule(plan, ask("U", "fecha", Moment(D[3], 480)), NOW)
    assert days_of(sim, "X") == {"x": D[3]}
    assert [(m.block.id, m.overdue) for m in sim.moves] == [("x", False)]
    assert work(sim.blocks) == work(plan.blocks)
