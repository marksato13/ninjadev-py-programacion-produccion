from datetime import date

from sqlalchemy import func, select
from sqlalchemy.orm import Session

from app.errors import RuleError
from app.modules.cuentas.service import Account
from app.modules.nucleo import service as nucleo
from app.modules.pedidos.service import Line

from .models import Delivery


def deliveries(db: Session) -> dict[int, list[tuple[date, int]]]:
    result: dict[int, list[tuple[date, int]]] = {}
    for d in db.scalars(select(Delivery).order_by(Delivery.delivered_on, Delivery.id)):
        result.setdefault(d.line_id, []).append((d.delivered_on, d.quantity))
    return result


def delivered(db: Session, line_id: int) -> int:
    return db.scalar(select(func.coalesce(func.sum(Delivery.quantity), 0)).where(Delivery.line_id == line_id)) or 0


def register(db: Session, user: Account, line: Line, quantity: int, today: date, *, seen: int | None = None) -> nucleo.Change:
    """Entrega parcial de hoy (RF-14)."""
    done = delivered(db, line.id)
    if seen is not None and seen != done:
        raise RuleError(409, f"{line.code} ya lleva {done} entregadas, no {seen}. Revisa si esta entrega ya está anotada.")
    missing = line.quantity - done
    if quantity > missing:
        raise RuleError(409, f"Faltan {missing} por entregar de {line.code}." if missing else f"{line.code} ya está entregada.")
    change = nucleo.record(db, user, "entrega", f"{line.code}: {quantity} entregadas a almacén.")
    add(db, line.id, quantity, today)
    return change


def add(db: Session, line_id: int, quantity: int, day: date) -> None:
    db.add(Delivery(line_id=line_id, delivered_on=day, quantity=quantity))
    db.flush()
