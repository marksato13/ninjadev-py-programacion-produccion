"""Despacho e instalación: qué puede salir, salidas, cuadrillas y trabajos en obra."""

from collections.abc import Mapping
from dataclasses import dataclass
from datetime import date

from sqlalchemy import func, select
from sqlalchemy.orm import Session

from app.errors import RuleError, not_found
from app.modules.almacen import service as almacen
from app.modules.calidad import service as calidad
from app.modules.cuentas.service import Account
from app.modules.nucleo import service as nucleo
from app.modules.pedidos import service as pedidos

from .models import Crew, Dispatch, DispatchLine, Installation

AREA = "instalaciones"


@dataclass(frozen=True)
class Outgoing:
    """Cuentas de una O.P.P. para salir hacia el cliente."""

    line: pedidos.Line
    approved: int
    stored: int
    """Lo que producción entregó a almacén (RF-14)."""
    taken: int
    """En despachos que no se anularon, hayan salido o no."""

    @property
    def ready(self) -> int:
        """Sale lo que está en almacén y aprobó Calidad."""
        return max(min(self.approved, self.stored) - self.taken, 0)


def outgoing(db: Session) -> list[Outgoing]:
    checked, stored = calidad.by_line(db), almacen.deliveries(db)
    taken: dict[int, int] = {}
    for item in dispatches(db):
        if item.status != "anulado":
            for l in item.lines:
                taken[l.line_id] = taken.get(l.line_id, 0) + l.quantity
    return [
        Outgoing(l, checked.get(l.id, calidad.Quality()).approved, sum(q for _, q in stored.get(l.id, [])), taken.get(l.id, 0))
        for l in pedidos.lines(db)
    ]


# ---------- Despachos ----------


def dispatches(db: Session) -> list[Dispatch]:
    return list(db.scalars(select(Dispatch).order_by(Dispatch.id.desc())))


def dispatch(db: Session, dispatch_id: int) -> Dispatch:
    found = db.get(Dispatch, dispatch_id)
    if found is None:
        raise not_found("ese despacho")
    return found


def plan(
    db: Session, user: Account, today: date, *, order: str, planned_on: date, address: str, receiver: str, transport: str, notes: str, lines: Mapping[str, int],
) -> nucleo.Change:
    owner = next((o for o in pedidos.orders(db) if o.number == order), None)
    if owner is None:
        raise not_found(f"el pedido «{order}»")
    if planned_on < today:
        raise RuleError(422, "La fecha de salida ya pasó.")
    can = {o.line.code: o for o in outgoing(db) if o.line.order == order}
    for code, quantity in lines.items():
        if code not in can:
            raise RuleError(422, f"{code} no es de {order}.")
        if quantity > can[code].ready:
            raise RuleError(409, f"De {code} pueden salir {can[code].ready}. Lo demás falta aprobar en Calidad o entregar a almacén.")
    number = f"DES-{(db.scalar(select(func.max(Dispatch.id))) or 0) + 1:04d}"
    change = nucleo.record(db, user, "despacho", f"{number} programado, de {order}.", area=AREA)
    db.add(Dispatch(
        number=number, order_id=owner.id, planned_on=planned_on, address=address, receiver=receiver, transport=transport, notes=notes,
        lines=[DispatchLine(line_id=can[code].line.id, quantity=quantity) for code, quantity in lines.items()],
    ))
    return change


def move_plan(db: Session, user: Account, today: date, dispatch_id: int, *, planned_on: date, address: str, receiver: str, transport: str, notes: str) -> nucleo.Change:
    """Corrige un despacho que todavía no sale. Lo que lleva no cambia: se anula y se hace otro."""
    item = dispatch(db, dispatch_id)
    if item.status != "programado":
        raise RuleError(409, f"{item.number} ya no está programado.")
    if planned_on < today and planned_on != item.planned_on:
        raise RuleError(422, "La fecha de salida ya pasó.")
    change = nucleo.record(db, user, "despacho", f"{item.number} corregido.", area=AREA)
    item.planned_on, item.address, item.receiver, item.transport, item.notes = planned_on, address, receiver, transport, notes
    return change


def advance(db: Session, user: Account, today: date, dispatch_id: int, status: str, text: str) -> nucleo.Change:
    """Sale, se entrega o se anula. `text` es quién recibió o por qué se anula."""
    item = dispatch(db, dispatch_id)
    steps = {"en_ruta": ("programado",), "entregado": ("en_ruta",), "anulado": ("programado", "en_ruta")}
    if item.status not in steps[status]:
        raise RuleError(409, f"{item.number} está {item.status.replace('_', ' ')}. Mira cómo quedó.")
    if status == "anulado" and not text:
        raise RuleError(422, "Escribe por qué se anula.")
    if status == "entregado" and not text:
        raise RuleError(422, "Escribe quién recibió.")
    if status == "en_ruta":
        # Una entrega a almacén pudo deshacerse después de programar la salida.
        can = {o.line.id: o for o in outgoing(db)}
        for l in item.lines:
            if can[l.line_id].taken > min(can[l.line_id].approved, can[l.line_id].stored):
                raise RuleError(409, f"{can[l.line_id].line.code} ya no tiene en almacén lo que lleva este despacho.")
    if status == "anulado" and _working(db, item.id):
        raise RuleError(409, f"{item.number} tiene una instalación. Anúlala primero.")
    # Quién recibió no va al registro: es el nombre de una persona.
    change = nucleo.record(db, user, "despacho", f"{item.number} {status.replace('_', ' ')}.", text if status == "anulado" else "", area=AREA)
    item.status = status
    if status == "anulado":
        item.reason = text
    elif status == "entregado":
        item.delivered_on, item.received_by = today, text
    return change


# ---------- Cuadrillas ----------


def crews(db: Session) -> list[Crew]:
    return list(db.scalars(select(Crew).order_by(Crew.name)))


def crew(db: Session, crew_id: int) -> Crew:
    found = db.get(Crew, crew_id)
    if found is None:
        raise not_found("esa cuadrilla")
    return found


def save_crew(db: Session, user: Account, crew_id: int | None, *, name: str, lead: str, phone: str, active: bool) -> nucleo.Change:
    item = crew(db, crew_id) if crew_id else None
    if db.scalar(select(Crew.id).where(func.lower(Crew.name) == name.lower(), Crew.id != (crew_id or 0))):
        raise RuleError(409, "Ya hay una cuadrilla con ese nombre.")
    change = nucleo.record(db, user, "cuadrilla", f"{name}: cuadrilla {'corregida' if item else 'añadida'}.", area=AREA)
    if item is None:
        item = Crew()
        db.add(item)
    item.name, item.lead, item.phone, item.active = name, lead, phone, active
    return change


# ---------- Instalaciones ----------


def installations(db: Session) -> list[Installation]:
    return list(db.scalars(select(Installation).order_by(Installation.id.desc())))


def _working(db: Session, dispatch_id: int) -> Installation | None:
    return db.scalar(select(Installation).where(Installation.dispatch_id == dispatch_id, Installation.status != "anulada"))


def _check(db: Session, today: date, owner: Dispatch, crew_id: int, starts_on: date, ends_on: date, own_id: int = 0) -> None:
    team = crew(db, crew_id)
    if not team.active:
        raise RuleError(409, f"{team.name} está inactiva.")
    if ends_on < starts_on:
        raise RuleError(422, "Termina antes de empezar.")
    if starts_on < today:
        raise RuleError(422, "La fecha de inicio ya pasó.")
    if starts_on < (owner.delivered_on or owner.planned_on):
        raise RuleError(422, f"{owner.number} llega después de esa fecha.")
    busy = db.scalar(select(Installation).where(
        Installation.crew_id == crew_id, Installation.id != own_id, Installation.status.in_(("programada", "en_curso")),
        Installation.starts_on <= ends_on, Installation.ends_on >= starts_on,
    ))
    if busy:
        raise RuleError(409, f"{team.name} ya tiene {busy.number} en esos días.")


def schedule(db: Session, user: Account, today: date, *, dispatch_id: int, crew_id: int, starts_on: date, ends_on: date, notes: str) -> nucleo.Change:
    owner = dispatch(db, dispatch_id)
    if owner.status == "anulado":
        raise RuleError(409, f"{owner.number} está anulado.")
    if found := _working(db, dispatch_id):
        raise RuleError(409, f"{owner.number} ya tiene {found.number}.")
    _check(db, today, owner, crew_id, starts_on, ends_on)
    number = f"INS-{(db.scalar(select(func.max(Installation.id))) or 0) + 1:04d}"
    change = nucleo.record(db, user, "instalacion", f"{number} programada, de {owner.number}.", area=AREA)
    db.add(Installation(number=number, dispatch_id=dispatch_id, crew_id=crew_id, starts_on=starts_on, ends_on=ends_on, notes=notes))
    return change


def installation(db: Session, installation_id: int) -> Installation:
    found = db.get(Installation, installation_id)
    if found is None:
        raise not_found("esa instalación")
    return found


def reschedule(db: Session, user: Account, today: date, installation_id: int, *, crew_id: int, starts_on: date, ends_on: date, notes: str) -> nucleo.Change:
    item = installation(db, installation_id)
    if item.status != "programada":
        raise RuleError(409, f"{item.number} ya no está programada.")
    _check(db, today, item.dispatch, crew_id, starts_on, ends_on, item.id)
    change = nucleo.record(db, user, "instalacion", f"{item.number} cambió de fecha o de cuadrilla.", area=AREA)
    item.crew_id, item.starts_on, item.ends_on, item.notes = crew_id, starts_on, ends_on, notes
    return change


def work(db: Session, user: Account, today: date, installation_id: int, status: str, text: str) -> nucleo.Change:
    """Empieza, termina o se anula. `text` es quién dio la conformidad o por qué se anula."""
    item = installation(db, installation_id)
    steps = {"en_curso": ("programada",), "terminada": ("en_curso",), "anulada": ("programada", "en_curso")}
    if item.status not in steps[status]:
        raise RuleError(409, f"{item.number} está {item.status.replace('_', ' ')}. Mira cómo quedó.")
    if status == "en_curso" and item.dispatch.status != "entregado":
        raise RuleError(409, f"{item.dispatch.number} todavía no se entrega en obra.")
    if status != "en_curso" and not text:
        raise RuleError(422, "Escribe por qué se anula." if status == "anulada" else "Escribe quién dio la conformidad.")
    change = nucleo.record(db, user, "instalacion", f"{item.number} {status.replace('_', ' ')}.", text if status == "anulada" else "", area=AREA)
    item.status = status
    if status == "anulada":
        item.reason = text
    elif status == "terminada":
        item.finished_on, item.accepted_by = today, text
    return change
