"""Mantenimiento: máquinas, fallas y trabajos preventivos."""

from dataclasses import dataclass
from datetime import date, datetime, timedelta

from sqlalchemy import func, select
from sqlalchemy.orm import Session

from app.errors import RuleError, not_found
from app.modules.cuentas.service import Account
from app.modules.nucleo import service as nucleo

from .models import Machine, MaintenanceOrder

AREA = "mantenimiento"
OPEN = ("pendiente", "en_curso")


@dataclass(frozen=True)
class State:
    machine: Machine
    stopped: bool
    due_on: date | None
    """Cuándo le toca el próximo preventivo."""
    planned: str | None
    """El preventivo que ya está abierto, si lo hay."""

    def overdue(self, today: date) -> bool:
        return self.machine.active and self.due_on is not None and self.due_on < today


def orders(db: Session) -> list[MaintenanceOrder]:
    return list(db.scalars(select(MaintenanceOrder).order_by(MaintenanceOrder.id.desc())))


def machines(db: Session) -> list[State]:
    open_orders = [o for o in orders(db) if o.status in OPEN]
    stopped = {o.machine_id for o in open_orders if o.stops}
    planned = {o.machine_id: o.number for o in open_orders if o.kind == "preventivo"}
    return [
        State(m, m.id in stopped, m.due_from + timedelta(days=m.every_days) if m.due_from and m.every_days else None, planned.get(m.id))
        for m in db.scalars(select(Machine).order_by(Machine.code))
    ]


def machine(db: Session, machine_id: int) -> Machine:
    found = db.get(Machine, machine_id)
    if found is None:
        raise not_found("esa máquina")
    return found


def save_machine(db: Session, user: Account, today: date, machine_id: int | None, *, code: str, name: str, area: str | None, every_days: int | None, active: bool) -> nucleo.Change:
    item = machine(db, machine_id) if machine_id else None
    if db.scalar(select(Machine.id).where(func.lower(Machine.code) == code.lower(), Machine.id != (machine_id or 0))):
        raise RuleError(409, f"{code} ya existe.")
    area_id = nucleo.area(db, area).id if area else None
    change = nucleo.record(db, user, "maquina", f"{code}: máquina {'corregida' if item else 'añadida'}.", area=AREA)
    if item is None:
        item = Machine()
        db.add(item)
    # Cambiar el plazo no mueve desde cuándo se cuenta; ponerlo por primera vez, sí.
    item.due_from = (item.due_from or today) if every_days else None
    item.code, item.name, item.area_id, item.every_days, item.active = code, name, area_id, every_days, active
    return change


def open_order(db: Session, user: Account, now: datetime, *, machine_id: int, kind: str, problem: str, stops: bool, planned_on: date) -> nucleo.Change:
    item = machine(db, machine_id)
    if not item.active:
        raise RuleError(409, f"{item.code} está inactiva.")
    if planned_on < now.date():
        raise RuleError(422, "La fecha del trabajo ya pasó.")
    if kind == "preventivo" and (found := next((s.planned for s in machines(db) if s.machine.id == machine_id), None)):
        raise RuleError(409, f"{item.code} ya tiene un preventivo abierto: {found}.")
    number = f"OM-{(db.scalar(select(func.max(MaintenanceOrder.id))) or 0) + 1:04d}"
    change = nucleo.record(db, user, "mantenimiento", f"{number}: {'falla' if kind == 'correctivo' else 'preventivo'} de {item.code}.", problem, area=AREA)
    db.add(MaintenanceOrder(number=number, machine_id=machine_id, kind=kind, problem=problem, stops=stops, planned_on=planned_on, opened_at=now, opened_by=user.name))
    return change


def advance(db: Session, user: Account, now: datetime, order_id: int, status: str, solution: str) -> nucleo.Change:
    item = db.get(MaintenanceOrder, order_id)
    if item is None:
        raise not_found("esa orden de mantenimiento")
    if item.status not in (("pendiente",) if status == "en_curso" else OPEN):
        raise RuleError(409, f"{item.number} está {item.status.replace('_', ' ')}. Mira cómo quedó.")
    if status != "en_curso" and not solution:
        raise RuleError(422, "Escribe qué se hizo." if status == "cerrada" else "Escribe por qué se anula.")
    change = nucleo.record(db, user, "mantenimiento", f"{item.number} {status.replace('_', ' ')}.", solution, area=AREA)
    item.status = status
    if status != "en_curso":
        item.solution, item.closed_at, item.closed_by = solution, now, user.name
    if status == "cerrada" and item.kind == "preventivo" and item.machine.every_days:
        item.machine.due_from = now.date()
    return change
