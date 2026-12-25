"""Reúne lo de cada módulo en la foto que ven las pantallas. Solo lee."""

from collections.abc import Iterable, Mapping
from datetime import datetime

from sqlalchemy.orm import Session

from app import demo
from app.modules.almacen import service as almacen
from app.modules.avance import service as avance
from app.modules.nucleo import service as nucleo
from app.modules.pedidos import service as pedidos
from app.modules.planificacion import service as planificacion
from app.motor import plan as motor
from app.motor.reprogramar import Simulation

from . import schemas as out


def moment(at: motor.Moment) -> out.MomentOut:
    return out.MomentOut(day=at.day, clock=at.clock)


def cells(values: Mapping[motor.Cell, int]) -> list[out.CellOut]:
    return [out.CellOut(area=area, day=day, value=value) for (area, day), value in sorted(values.items())]


def blocks(
    items: Iterable[motor.Block], slots: Mapping[str, motor.Slot], details: Mapping[str, planificacion.Detail],
) -> list[out.BlockOut]:
    return [
        out.BlockOut(
            id=b.id, activity=b.activity, line=b.line, area=b.area, day=b.day, minutes=b.minutes, people=b.people, seq=b.seq,
            per_batch=b.per_batch, slot=out.SlotOut(start=slots[b.id].start, end=slots[b.id].end),
            name=details[b.activity].name, lot=details[b.activity].lot, units=details[b.activity].units,
        )
        for b in items
    ]


def plan(db: Session, now: datetime) -> out.PlanOut:
    program = planificacion.load(db, now)
    p = program.plan
    base = planificacion.baseline(db, program)
    families = nucleo.families(db)
    family = {f.id: f.code for f in families}
    delivered = almacen.deliveries(db)
    values = nucleo.settings(db)
    ids = {b.id for b in p.blocks}
    with_blocks = {b.line for b in p.blocks}
    # RN-12: lo entregado sale de la vista cuando ya no tiene trabajo en los días que se enseñan.
    lines = [l for l in program.lines.values() if l.status != "entregado" or l.code in with_blocks]
    orders = {l.order for l in lines}
    codes = {l.code for l in lines}
    this_week = nucleo.monday(program.now.day)
    return out.PlanOut(
        version=nucleo.version(db), now=moment(program.now), demo=demo.enabled(db),
        days=[
            out.DayOut(day=d.day, week=(nucleo.monday(d.day) - this_week).days // 7, periods=list(d.periods)) for d in p.days
        ],
        areas=[out.AreaOut(code=a.code, name=a.name, people=program.staff.get((a.code, program.now.day), 0)) for a in nucleo.areas(db)],
        families=[out.FamilyOut(code=f.code, name=f.name, route=list(f.route)) for f in families],
        reasons=[out.ReasonOut(id=r.id, name=r.name, needs_detail=r.needs_detail) for r in planificacion.reasons(db)],
        settings=out.SettingsOut(**{key: values[key] for key in out.SettingsOut.model_fields}),
        orders=[
            out.OrderOut(number=o.number, quote=o.quote, customer=o.customer, priority=o.priority)  # type: ignore[arg-type]
            for o in pedidos.orders(db) if o.number in orders
        ],
        lines=[
            out.LineOut(
                code=l.code, order=l.order, product=l.product, quantity=l.quantity, family=family[l.family_id],
                status=l.status, commercial=l.commercial, planned=l.planned,  # type: ignore[arg-type]
                deliveries=[out.DeliveryOut(day=day, quantity=n) for day, n in delivered.get(l.id, [])],
            )
            for l in lines
        ],
        blocks=blocks(p.blocks, motor.timetable(p.blocks, p.people), program.details),
        baseline=blocks([b for b in base if b.line in codes], {b.id: b.slot for b in base if b.slot}, program.details),
        progress=[
            out.ProgressOut(block=str(b), pct=d.pct, minutes=d.minutes)
            for b, d in sorted(avance.progress(db).items()) if str(b) in ids
        ],
        waits=[
            out.WaitOut(
                id=w.id, block=str(w.block_id), reason=w.reason_id, detail=w.detail,
                opened=w.opened_at.astimezone(now.tzinfo).date(), expected=w.expected_on,
                closed=w.closed_at.astimezone(now.tzinfo).date() if w.closed_at else None, lost_minutes=w.lost_minutes,
            )
            for w in planificacion.waits(db) if str(w.block_id) in ids
        ],
        staff=cells(program.staff),
        present=cells({k: v for k, v in p.people.items() if program.staff.get(k) != v}),
        overtime=cells(p.overtime),
        log=[out.LogOut(id=c.id, at=c.at, who=c.who, summary=c.summary, reason=c.reason) for c in nucleo.log(db)],
    )


def simulation(program: planificacion.Program, sim: Simulation) -> out.SimulationOut:
    return out.SimulationOut(
        blocks=blocks(sim.blocks, motor.timetable(sim.blocks, program.plan.people), program.details),
        overtime=cells(sim.overtime), added_overtime=sim.added_overtime,
        moves=[
            out.MoveOut(
                block=m.block.id, overdue=m.overdue, pieces=[out.PieceOut(day=p.day, minutes=p.minutes) for p in m.pieces],
            )
            for m in sim.moves
        ],
        finishes=[out.FinishOut(line=f.line, before=f.before, after=f.after, late=f.late) for f in sim.finishes],
        unplaced=sim.unplaced, pending=sim.pending, kept=sim.kept,
    )
