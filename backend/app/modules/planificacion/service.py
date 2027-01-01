"""Desglose, programa, personas y esperas. Lee la base, resuelve la fecha y se la pasa al motor."""

from collections import defaultdict
from collections.abc import Iterable, Mapping, Sequence
from dataclasses import dataclass, replace
from datetime import date, datetime, timedelta
from decimal import Decimal

from sqlalchemy import func, select
from sqlalchemy.orm import Session

from app.errors import RuleError, not_found
from app.modules.almacen import service as almacen
from app.modules.avance import service as avance
from app.modules.cuentas.service import Account
from app.modules.nucleo import service as nucleo
from app.modules.pedidos import service as pedidos
from app.motor import entregas
from app.motor import plan as motor
from app.motor.reprogramar import Mode, Request, Simulation, fit_new, reschedule

from .models import Activity, ActivityType, Attendance, BaselineBlock, Block, Overtime, Reschedule, Wait, WaitReason


@dataclass(frozen=True)
class Detail:
    """Lo que se enseña de una actividad y el motor no necesita."""

    name: str
    lot: str
    units: int | None


@dataclass(frozen=True)
class Program:
    """El programa entero en un momento, listo para el motor y para las pantallas."""

    now: motor.Moment
    plan: motor.Plan
    lines: Mapping[str, pedidos.Line]
    details: Mapping[str, Detail]
    """Por identificador de actividad."""
    staff: Mapping[motor.Cell, int]
    """Plantilla, sin las ausencias de cada día."""
    first: date

    @property
    def next_day(self) -> motor.WorkDay:
        found = next((d for d in self.plan.days if d.day > self.now.day and d.minutes), None)
        if found is None:
            raise RuleError(409, "No hay días laborables por delante en el calendario.")
        return found


# ---------- Lectura ----------


def load(db: Session, now: datetime) -> Program:
    """Desde el lunes de la O.P.P. abierta más antigua hasta el final de las semanas programables."""
    at = nucleo.moment(now)
    lines = {l.id: l for l in pedidos.lines(db)}
    area_codes = {a.id: (a.position, a.code) for a in nucleo.areas(db)}
    activities = {a.id: (a, t) for a, t in db.execute(select(Activity, ActivityType).join(ActivityType, ActivityType.id == Activity.type_id))}
    # El trabajo de un pedido anulado sigue guardado, pero ya no ocupa a nadie.
    rows = [b for b in db.scalars(select(Block)) if activities[b.activity_id][0].line_id in lines]
    open_days = [b.day for b in rows if lines[activities[b.activity_id][0].line_id].status != "entregado"]
    this_week = nucleo.monday(at.day)
    first = min([this_week, *(nucleo.monday(d) for d in open_days)])
    weeks = int(nucleo.settings(db)["horizon_weeks"])
    last = max([this_week + timedelta(days=weeks * 7 - 1), *(b.day for b in rows)])

    rows = [b for b in rows if b.day >= first]
    used = {b.day for b in rows}
    days = tuple(d for d in nucleo.calendar(db, first, last) if d.minutes or d.day in used or d.day == at.day)
    staff = nucleo.staffing(db, [d.day for d in days])
    codes = {key: code for key, (_, code) in area_codes.items()}
    # Si la plantilla bajó después, no puede haber más presentes que plantilla.
    present = {
        (codes[a.area_id], a.day): min(a.people, staff.get((codes[a.area_id], a.day), 0))
        for a in db.scalars(select(Attendance).where(Attendance.day >= first))
    }
    extra = {(codes[o.area_id], o.day): o.minutes for o in db.scalars(select(Overtime).where(Overtime.day >= first))}

    def order(b: Block) -> tuple[int, date, int, int]:
        return area_codes[activities[b.activity_id][1].area_id][0], b.day, b.position, b.id

    blocks = []
    for b in sorted(rows, key=order):
        activity, kind = activities[b.activity_id]
        blocks.append(motor.Block(
            id=str(b.id), activity=str(activity.id), line=lines[activity.line_id].code, area=codes[kind.area_id],
            day=b.day, minutes=b.minutes, people=b.people, seq=activity.position, per_batch=activity.kind == "por_lote",
            slot=None if b.slot_start is None or b.slot_end is None else motor.Slot(b.slot_start, b.slot_end),
        ))
    ids = {b.id for b in blocks}
    return Program(
        now=at,
        plan=motor.Plan(
            days=days, blocks=tuple(blocks),
            lines={l.code: motor.Line(l.commercial, l.high, l.status == "entregado") for l in lines.values()},
            people={**staff, **present}, overtime=extra,
            progress={str(k): v.pct for k, v in avance.progress(db).items() if str(k) in ids},
            waiting=frozenset(str(i) for i in db.scalars(select(Wait.block_id).where(Wait.closed_at.is_(None)))),
        ),
        lines={l.code: l for l in lines.values()},
        details={str(a.id): Detail(t.name, a.lot, a.units) for a, t in activities.values()},
        staff=staff, first=first,
    )


def baseline(db: Session, program: Program) -> list[motor.Block]:
    """El plan original de las O.P.P. que se están viendo."""
    codes = {a.id: a.code for a in nucleo.areas(db)}
    lines = {l.id: l.code for l in program.lines.values()}
    query = (
        select(BaselineBlock, Activity, ActivityType)
        .join(Activity, Activity.id == BaselineBlock.activity_id).join(ActivityType, ActivityType.id == Activity.type_id)
        .where(BaselineBlock.day >= program.first).order_by(BaselineBlock.id)
    )
    return [
        motor.Block(
            id=str(b.id), activity=str(a.id), line=lines[a.line_id], area=codes[t.area_id], day=b.day, minutes=b.minutes,
            people=b.people, seq=a.position, per_batch=a.kind == "por_lote", slot=motor.Slot(b.slot_start, b.slot_end),
        )
        for b, a, t in db.execute(query) if a.line_id in lines
    ]


def reasons(db: Session) -> list[WaitReason]:
    return list(db.scalars(select(WaitReason).order_by(WaitReason.position)))


def waits(db: Session) -> list[Wait]:
    return list(db.scalars(select(Wait).order_by(Wait.id.desc())))


# ---------- Pedidos nuevos ----------


@dataclass(frozen=True)
class NewActivity:
    row: int
    """Línea del texto pegado, para señalar el error."""
    line: str
    quantity: int
    area: str
    name: str
    minutes: int
    per_batch: bool


def check_breakdown(db: Session, new_lines: Sequence[pedidos.NewLine], activities: Sequence[NewActivity]) -> None:
    """Las validaciones de RF-03, todas a la vez y cada una con su línea."""
    errors: list[dict[str, object]] = []
    quantity = {l.code: l.quantity for l in new_lines}
    areas = {a.code for a in nucleo.areas(db)}
    for a in activities:
        if not a.line:
            errors.append({"row": a.row, "field": "opp", "message": "Falta la O.P.P."})
        elif a.line not in quantity:
            errors.append({"row": a.row, "field": "opp", "message": f"{a.line} no está entre las líneas del pedido."})
        elif a.quantity != quantity[a.line]:
            errors.append({"row": a.row, "field": "qty", "message": f"El pedido dice {quantity[a.line]} y aquí pone {a.quantity}."})
        if a.area not in areas:
            errors.append({"row": a.row, "field": "area", "message": f"«{a.area}» no es un área."})
    empty = set(quantity) - {a.line for a in activities}
    errors.extend({"row": None, "field": "opp", "message": f"{code} no tiene actividades en el desglose."} for code in sorted(empty))
    if errors:
        raise RuleError(422, "El desglose tiene errores. No se guardó nada.", errors)


def fit(db: Session, now: datetime, new_lines: Sequence[pedidos.NewLine], activities: Sequence[NewActivity]) -> tuple[Program, list[motor.Block], int]:
    """Dónde cabría un pedido nuevo, desde el siguiente día laborable y sin mover a nadie (RN-11)."""
    program = load(db, now)
    quantity = {l.code: l.quantity for l in new_lines}
    start = program.next_day
    blocks = [
        motor.Block(
            id=f"a{i}", activity=f"a{i}", line=a.line, area=a.area, day=start.day, seq=i, people=1, per_batch=a.per_batch,
            minutes=a.minutes if a.per_batch else a.minutes * quantity[a.line],
        )
        for i, a in enumerate(activities)
    ]
    placed, unplaced = fit_new(
        program.plan, blocks, motor.Moment(start.day, start.periods[0][0]), int(nucleo.settings(db)["min_piece_minutes"]),
    )
    return program, list(placed), unplaced


def _activity_type(db: Session, area_id: int, name: str) -> int:
    """La actividad del catálogo con ese nombre o código en esa área; si es nueva, se añade (RF-15)."""
    query = select(ActivityType.id).where(ActivityType.area_id == area_id)
    found = db.scalar(query.where(func.lower(ActivityType.name) == name.lower())) or db.scalar(
        query.where(func.lower(ActivityType.code) == name.lower())
    )
    if found is None:
        row = ActivityType(area_id=area_id, name=name)
        db.add(row)
        db.flush()
        found = row.id
    return found


def add_activity(
    db: Session, *, line_id: int, area_id: int, name: str, position: int, per_batch: bool, minutes: Decimal,
    units: int | None = None, lot: str = "",
) -> int:
    row = Activity(
        line_id=line_id, type_id=_activity_type(db, area_id, name), position=position,
        kind="por_lote" if per_batch else "por_unidad", minutes=minutes, units=units, lot=lot,
    )
    db.add(row)
    db.flush()
    return row.id


def register_order(
    db: Session, user: Account, now: datetime, *, number: str, quote: str, customer: str, priority: str,
    commercial: date, planned: date | None, new_lines: Sequence[pedidos.NewLine], activities: Sequence[NewActivity],
) -> nucleo.Change:
    """Guarda el pedido y lo programa, todo o nada (RF-02, RF-03, RF-04)."""
    if priority == "alta" and not user.can("produccion.aprobar"):
        raise RuleError(403, "La prioridad alta la pone supervisión.")
    if commercial < now.date() or (planned and planned < now.date()):
        raise RuleError(422, "La fecha del pedido ya pasó.")
    check_breakdown(db, new_lines, activities)
    program, placed, unplaced = fit(db, now, new_lines, activities)
    if unplaced:
        raise RuleError(409, f"Quedan {unplaced} minutos que no entran en las semanas programables. No se guardó nada.")

    count = len(new_lines)
    change = nucleo.record(db, user, "pedido", f"{number} registrado con {count} {'línea' if count == 1 else 'líneas'}.")
    line_ids = pedidos.register(
        db, number=number, quote=quote, customer=customer, priority=priority, commercial=commercial,
        planned=planned or commercial, new_lines=new_lines,
    )
    area_ids = {a.code: a.id for a in nucleo.areas(db)}
    ids = {
        f"a{i}": add_activity(
            db, line_id=line_ids[a.line], area_id=area_ids[a.area], name=a.name, position=i, per_batch=a.per_batch,
            minutes=Decimal(a.minutes),
        )
        for i, a in enumerate(activities)
    }
    used: dict[motor.Cell, int] = defaultdict(int)
    for b in program.plan.blocks:
        used[b.area, b.day] += 1
    for b in placed:
        db.add(Block(activity_id=ids[b.activity], day=b.day, minutes=b.minutes, people=b.people, position=used[b.area, b.day]))
        used[b.area, b.day] += 1
    save_baseline(db, [replace(b, activity=str(ids[b.activity])) for b in placed], motor.timetable([*program.plan.blocks, *placed], program.plan.people))
    nucleo.check_rules(db)
    return change


def save_baseline(db: Session, blocks: Iterable[motor.Block], slots: Mapping[str, motor.Slot]) -> None:
    db.add_all(
        BaselineBlock(
            activity_id=int(b.activity), day=b.day, minutes=b.minutes, people=b.people,
            slot_start=slots[b.id].start, slot_end=slots[b.id].end,
        )
        for b in blocks
    )


def _live_order(db: Session, number: str) -> pedidos.Order:
    order = next((o for o in pedidos.orders(db) if o.number == number), None)
    if order is None:
        raise not_found(f"el pedido «{number}»")
    if order.cancelled_on:
        raise RuleError(409, f"{number} se anuló el {order.cancelled_on:%d/%m/%Y}.")
    return order


def cancel_order(db: Session, user: Account, now: datetime, number: str, reason: str) -> nucleo.Change:
    """Anula un pedido entero: libera su sitio en el programa y sus materiales. Lo trabajado queda en el registro.

    Con algo ya entregado a almacén no se puede: ese producto existe y hay que decidir qué se hace con él.
    """
    _live_order(db, number)
    lines = [l for l in pedidos.lines(db) if l.order == number]
    if stored := next((l.code for l in lines if almacen.delivered(db, l.id)), None):
        raise RuleError(409, f"{stored} ya tiene unidades en almacén: {number} no se puede anular.")
    count = len(lines)
    change = nucleo.record(db, user, "anulacion", f"{number} anulado: {count} O.P.P. {'sale' if count == 1 else 'salen'} del programa.", reason)
    pedidos.cancel(db, number, reason, now.date())
    almacen.release(db, [l.id for l in lines])
    nucleo.check_rules(db)
    return change


def edit_order(
    db: Session, user: Account, now: datetime, number: str, *, quote: str | None, customer: str | None, priority: str | None,
    line_edits: Sequence[pedidos.LineEdit],
) -> nucleo.Change:
    """Corrige los datos de un pedido. No mueve el programa: si una fecha deja de cumplirse, se avisa (RN-07)."""
    order = _live_order(db, number)
    if priority is not None and priority != order.priority and not user.can("produccion.aprobar"):
        raise RuleError(403, "La prioridad la fija supervisión.")
    lines = {l.code: l for l in pedidos.lines(db)}
    changed = [name for name, new, old in (
        ("cotización", quote, order.quote), ("cliente", customer, order.customer), ("prioridad", priority, order.priority),
    ) if new is not None and new != old]
    for e in line_edits:
        old = lines.get(e.code)
        if old is None or old.order != number:
            raise not_found(f"la O.P.P. «{e.code}» en {number}")
        if e.product not in (None, old.product):
            changed.append(f"producto de {e.code}")
        for name, new, before in (("fecha comercial", e.commercial, old.commercial), ("fecha planeada", e.planned, old.planned)):
            if new is None or new == before:
                continue
            if new < now.date():
                raise RuleError(422, f"La {name} de {e.code} ya pasó.")
            changed.append(f"{name} de {e.code} al {new:%d/%m/%Y}")
    if not changed:
        raise RuleError(422, "No hay nada que guardar: los datos son los mismos.")
    change = nucleo.record(db, user, "edicion", f"{number} corregido: {', '.join(changed)}.")
    pedidos.edit(db, number, quote=quote, customer=customer, priority=priority, line_edits=line_edits)
    nucleo.check_rules(db)
    return change


# ---------- Catálogo (RF-15) ----------


@dataclass(frozen=True)
class CatalogItem:
    id: int
    code: str
    area: str
    name: str
    uses: int
    """En cuántas actividades del desglose aparece."""


def catalog(db: Session) -> list[CatalogItem]:
    areas = {a.id: (a.position, a.code) for a in nucleo.areas(db)}
    uses = dict(db.execute(select(Activity.type_id, func.count()).group_by(Activity.type_id)).all())
    rows = sorted(db.scalars(select(ActivityType)), key=lambda t: (areas[t.area_id][0], t.name.lower()))
    return [CatalogItem(t.id, t.code or "", areas[t.area_id][1], t.name, uses.get(t.id, 0)) for t in rows]


def save_type(db: Session, user: Account, *, type_id: int | None, area: str | None, name: str, code: str) -> nucleo.Change:
    """Añade una actividad al catálogo o corrige la que hay. El nombre nuevo se ve en todos los pedidos que la usan."""
    row = db.get(ActivityType, type_id) if type_id is not None else ActivityType(area_id=nucleo.area(db, area or "").id)
    if row is None:
        raise not_found("esa actividad en el catálogo")
    others = db.scalars(select(ActivityType).where(ActivityType.id != (type_id or 0))).all()
    if any(o.area_id == row.area_id and o.name.lower() == name.lower() for o in others):
        raise RuleError(409, f"«{name}» ya está en el catálogo de esa área.")
    if code and (taken := next((o for o in others if (o.code or "").lower() == code.lower()), None)):
        raise RuleError(409, f"El código {code} ya es de «{taken.name}».")
    verb = "añadida al" if type_id is None else "corregida en el"
    change = nucleo.record(db, user, "catalogo", f"{name}{f' ({code})' if code else ''}: {verb} catálogo.")
    row.name, row.code = name, code or None
    db.add(row)
    return change


def work_on(db: Session, day: date) -> int:
    """Actividades programadas ese día."""
    live = [l.id for l in pedidos.lines(db)]
    return db.scalar(select(func.count()).select_from(Block).join(Activity, Activity.id == Block.activity_id).where(Block.day == day, Activity.line_id.in_(live))) or 0


# ---------- Reprogramar ----------


def simulate(
    db: Session, now: datetime, line: str, start: motor.Moment, overtime: int, modes: Iterable[Mode],
) -> tuple[Program, dict[Mode, Simulation]]:
    program = load(db, now)
    pedidos.line(db, line)
    if start.day <= program.now.day:
        raise RuleError(422, "Un cambio rige desde mañana o después: la hoja de hoy no se toca.")
    if start.day not in {d.day for d in program.plan.days if d.minutes}:
        raise RuleError(422, "Ese día no se trabaja o está fuera de las semanas programables.")
    piece = int(nucleo.settings(db)["min_piece_minutes"])
    return program, {m: reschedule(program.plan, Request(line, start, m, overtime, piece), program.now) for m in modes}


TITLES: dict[Mode, str] = {
    "primero": "ponerlo primero", "extra": "ponerlo primero, con horas extra", "fecha": "correr su fecha",
}


def apply_reschedule(
    db: Session, user: Account, now: datetime, *, line: str, start: motor.Moment, overtime: int, mode: Mode, reason: str,
    seen: int,
) -> nucleo.Change:
    """Confirma una reprogramación. `seen` es la versión del programa que la persona estaba mirando."""
    if mode != "fecha" and not user.can("produccion.aprobar"):
        raise RuleError(403, "Poner una O.P.P. primero le da prioridad alta, y eso lo confirma supervisión.")
    if seen != nucleo.version(db):
        raise RuleError(409, "El programa cambió mientras lo mirabas. Revisa el resultado y confirma otra vez.")
    program, sims = simulate(db, now, line, start, overtime, [mode])
    sim = sims[mode]
    if not sim.moves:
        raise RuleError(409, "Con esta salida el programa queda igual.")
    if sim.unplaced:
        raise RuleError(409, f"Quedan {sim.unplaced} minutos sin sitio en las semanas programables.")

    target = program.lines[line]
    moved = len(sim.moves)
    clock = f"{start.clock // 60:02}:{start.clock % 60:02}"
    change = nucleo.record(
        db, user, "reprogramacion",
        f"{line}: {TITLES[mode]}, desde el {start.day:%d/%m} a las {clock}. "
        f"{moved} {'actividad movida' if moved == 1 else 'actividades movidas'}.",
        reason,
    )
    rows = {str(b.id): b for b in db.scalars(select(Block).where(Block.day >= program.first))}
    position: dict[motor.Cell, int] = defaultdict(int)
    for b in sim.blocks:
        row = rows.get(b.id)
        if row is None:
            row = Block(activity_id=int(b.activity), people=b.people)
            db.add(row)
        row.day, row.minutes, row.position = b.day, b.minutes, position[b.area, b.day]
        row.slot_start, row.slot_end = (b.slot.start, b.slot.end) if b.slot else (None, None)
        position[b.area, b.day] += 1
    for block, pct in sim.progress.items():
        avance.save(db, int(block), pct)
    _save_overtime(db, {cell: n for cell, n in sim.overtime.items() if program.plan.overtime.get(cell) != n})
    if mode == "fecha":
        pedidos.set_planned(db, target.id, max(b.day for b in sim.blocks if b.line == line))
    else:
        pedidos.give_priority(db, target.id)
    db.add(Reschedule(
        change_id=change.id, line_id=target.id, mode=mode, starts_on=start.day, starts_at=start.clock, reason=reason,
        moved=moved, added_overtime=sim.added_overtime,
    ))
    nucleo.check_rules(db)
    return change


# ---------- Personas y capacidad ----------


def _save_overtime(db: Session, values: Mapping[motor.Cell, int]) -> None:
    ids = {a.code: a.id for a in nucleo.areas(db)}
    for (area, day), minutes in values.items():
        row = db.scalar(select(Overtime).where(Overtime.area_id == ids[area], Overtime.day == day))
        if row is None:
            row = Overtime(area_id=ids[area], day=day)
            db.add(row)
        row.minutes = minutes


def _future(day: date, now: datetime) -> None:
    if day <= now.date():
        raise RuleError(422, "Lo de hoy y lo pasado ya está repartido: se cambia desde mañana.")


def set_overtime(db: Session, user: Account, now: datetime, area: str, day: date, minutes: int) -> nucleo.Change:
    _future(day, now)
    found = nucleo.area(db, area)
    change = nucleo.record(db, user, "horas_extra", f"{found.name}, {day:%d/%m}: {minutes} minutos extra.")
    _save_overtime(db, {(area, day): minutes})
    return change


def set_present(db: Session, user: Account, now: datetime, area: str, day: date, people: int) -> nucleo.Change:
    """Presentes un día concreto. La plantilla no cambia (RF-18)."""
    _future(day, now)
    found = nucleo.area(db, area)
    staff = nucleo.staffing(db, [day]).get((area, day), 0)
    if people > staff:
        raise RuleError(422, f"{found.name} tiene {staff} en plantilla ese día.")
    change = nucleo.record(db, user, "presentes", f"{found.name}, {day:%d/%m}: {people} presentes.")
    row = db.scalar(select(Attendance).where(Attendance.area_id == found.id, Attendance.day == day))
    if people == staff:
        # Igual que la plantilla no es una excepción: si después cambia la plantilla, este día la sigue.
        if row is not None:
            db.delete(row)
        return change
    if row is None:
        row = Attendance(area_id=found.id, day=day)
        db.add(row)
    row.people = people
    return change


def _block(db: Session, block_id: int) -> tuple[Block, Activity, ActivityType, pedidos.Line]:
    found = db.execute(
        select(Block, Activity, ActivityType).join(Activity, Activity.id == Block.activity_id)
        .join(ActivityType, ActivityType.id == Activity.type_id).where(Block.id == block_id)
    ).one_or_none()
    if found is None:
        raise not_found("esa actividad en el programa")
    line = next((l for l in pedidos.lines(db) if l.id == found[1].line_id), None)
    if line is None:
        raise RuleError(409, "El pedido de esa actividad se anuló.")
    return found[0], found[1], found[2], line


def set_people(db: Session, user: Account, now: datetime, block_id: int, people: int) -> nucleo.Change:
    """Cuántas personas hacen una actividad, no quiénes (RF-06, pregunta 21)."""
    block, _, kind, line = _block(db, block_id)
    _future(block.day, now)
    code = next(a.code for a in nucleo.areas(db) if a.id == kind.area_id)
    staff = nucleo.staffing(db, [block.day]).get((code, block.day), 0)
    if people > staff:
        raise RuleError(422, f"El área tiene {staff} en plantilla ese día.")
    change = nucleo.record(db, user, "personas", f"{line.code}, {kind.name}: {people} personas.")
    block.people = people
    return change


# ---------- Avance y esperas ----------


def refresh_status(db: Session, line_id: int) -> None:
    """Actualiza el estado de la O.P.P. en la misma transacción (RN-08)."""
    db.flush()
    done = avance.progress(db)
    blocks = db.scalars(select(Block.id).join(Activity, Activity.id == Block.activity_id).where(Activity.line_id == line_id)).all()
    pct = [done[b].pct if b in done else 0 for b in blocks]
    pedidos.set_status(
        db, line_id, started=any(pct), finished=bool(pct) and all(p == 100 for p in pct),
        delivered=almacen.delivered(db, line_id),
    )


def finished(db: Session, lines: Iterable[pedidos.Line]) -> dict[int, int]:
    """Unidades terminadas de cada O.P.P. según el avance anotado."""
    wanted = {l.id: l.quantity for l in lines}
    done = avance.progress(db)
    activities = db.scalars(select(Activity).where(Activity.line_id.in_(wanted))).all()
    blocks: dict[int, list[tuple[int, int]]] = defaultdict(list)
    for b in db.scalars(select(Block).where(Block.activity_id.in_([a.id for a in activities]))):
        blocks[b.activity_id].append((b.minutes, done[b.id].pct if b.id in done else 0))
    work: dict[int, list[entregas.Work]] = defaultdict(list)
    for a in activities:
        work[a.line_id].append(entregas.Work(a.type_id, a.units or wanted[a.line_id], tuple(blocks[a.id])))
    return {id_: entregas.finished(quantity, work[id_]) for id_, quantity in wanted.items()}


def _reason(db: Session, reason_id: int, detail: str) -> WaitReason:
    reason = db.get(WaitReason, reason_id)
    if reason is None:
        raise not_found("ese motivo de espera")
    if reason.needs_detail and not detail:
        raise RuleError(422, "Explica el motivo.")
    return reason


def _open_wait(db: Session, block_id: int) -> Wait | None:
    return db.scalar(select(Wait).where(Wait.block_id == block_id, Wait.closed_at.is_(None)))


def _close(db: Session, wait: Wait, now: datetime) -> None:
    """RN-04: los minutos de turno que duró la espera son tiempo muerto."""
    opened = wait.opened_at.astimezone(now.tzinfo)
    days = nucleo.calendar(db, opened.date(), max(opened, now).date())
    wait.closed_at = max(opened, now)
    wait.lost_minutes = motor.worked_between(days, nucleo.moment(opened), nucleo.moment(max(opened, now)))
    db.flush()


def record_progress(
    db: Session, user: Account, now: datetime, block_id: int, *, pct: int | None, minutes: float | None, reason_id: int | None,
    keep_wait: bool = False, detail: str = "",
) -> nucleo.Change:
    """Avance, minutos reales y motivo de espera en un solo guardado (RF-08, RF-10, RF-19). Sin `pct` se conserva el avance."""
    block, _, kind, line = _block(db, block_id)
    if pct is None:
        done = avance.progress(db).get(block_id)
        pct = done.pct if done else 0
    change = nucleo.record(db, user, "avance", f"{line.code}, {kind.name}: avance {pct} %.")
    avance.save(db, block_id, pct, minutes)
    # Lo que ya está hecho no espera nada.
    current = _open_wait(db, block_id)
    if keep_wait and current:
        reason_id = current.reason_id
    wanted = None if pct == 100 else reason_id
    if current and current.reason_id != wanted:
        _close(db, current, now)
    if wanted is not None and (current is None or current.reason_id != wanted):
        # Desde el tablero el detalle es opcional también en «Otro»: se completa en la pantalla de esperas.
        if db.get(WaitReason, wanted) is None:
            raise not_found("ese motivo de espera")
        db.add(Wait(block_id=block_id, reason_id=wanted, detail=detail, opened_at=now, expected_on=now.date() + timedelta(days=1)))
    refresh_status(db, line.id)
    return change


def open_wait(db: Session, user: Account, now: datetime, block_id: int, reason_id: int, detail: str, expected: date) -> nucleo.Change:
    _, _, kind, line = _block(db, block_id)
    reason = _reason(db, reason_id, detail)
    if expected < now.date():
        raise RuleError(422, "La fecha en que se resolvería ya pasó.")
    if _open_wait(db, block_id):
        raise RuleError(409, "Esa actividad ya está en espera.")
    done = avance.progress(db).get(block_id)
    if done and done.pct == 100:
        raise RuleError(409, "Esa actividad ya está terminada.")
    change = nucleo.record(db, user, "espera", f"{line.code}, {kind.name}: en espera, {reason.name.lower()}.")
    db.add(Wait(block_id=block_id, reason_id=reason_id, detail=detail, opened_at=now, expected_on=expected))
    return change


def close_wait(db: Session, user: Account, now: datetime, wait_id: int) -> nucleo.Change:
    wait = db.get(Wait, wait_id)
    if wait is None:
        raise not_found("esa espera")
    if wait.closed_at is not None:
        raise RuleError(409, "Esa espera ya estaba cerrada.")
    _, _, kind, line = _block(db, wait.block_id)
    change = nucleo.record(db, user, "espera", f"{line.code}, {kind.name}: espera cerrada.")
    _close(db, wait, now)
    return change
