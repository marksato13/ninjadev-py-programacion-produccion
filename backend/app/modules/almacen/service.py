from collections.abc import Iterable
from dataclasses import dataclass, field
from datetime import date, datetime
from decimal import Decimal

from sqlalchemy import func, select
from sqlalchemy.orm import Session

from app.errors import RuleError, not_found
from app.modules.cuentas.service import Account
from app.modules.nucleo import service as nucleo
from app.modules.pedidos.service import Line

from .models import Delivery, Material, Reservation, StockMove

AREA = "almacen"
ZERO = Decimal(0)


def deliveries(db: Session) -> dict[int, list[tuple[date, int]]]:
    result: dict[int, list[tuple[date, int]]] = {}
    for d in db.scalars(select(Delivery).order_by(Delivery.delivered_on, Delivery.id)):
        result.setdefault(d.line_id, []).append((d.delivered_on, d.quantity))
    return result


def delivered(db: Session, line_id: int) -> int:
    return db.scalar(select(func.coalesce(func.sum(Delivery.quantity), 0)).where(Delivery.line_id == line_id)) or 0


def register(db: Session, user: Account, line: Line, quantity: int, today: date, *, ready: int, seen: int | None = None, reason: str = "") -> nucleo.Change:
    """Entrega parcial de hoy (RF-14). `ready` son las unidades terminadas según el avance: pasar de ahí lo autoriza supervisión con un motivo."""
    done = delivered(db, line.id)
    if seen is not None and seen != done:
        raise RuleError(409, f"{line.code} ya lleva {done} entregadas, no {seen}. Revisa si esta entrega ya está anotada.")
    missing = line.quantity - done
    if quantity > missing:
        raise RuleError(409, f"Faltan {missing} por entregar de {line.code}." if missing else f"{line.code} ya está entregada.")
    summary, free = f"{line.code}: {quantity} entregadas a almacén", max(0, ready - done)
    if quantity <= free:
        change = nucleo.record(db, user, "entrega", f"{summary}.")
    elif not user.can("produccion.aprobar"):
        raise RuleError(409, f"Según el avance anotado se pueden entregar {free} de {line.code}. Anota lo que falte, o pide a supervisión que autorice la entrega.")
    elif not reason:
        raise RuleError(409, f"Según el avance anotado se pueden entregar {free} de {line.code}. Para entregar más, escribe el motivo.")
    else:
        change = nucleo.record(db, user, "entrega", f"{summary} con autorización: el avance anotado daba para {free}.", reason)
    add(db, line.id, quantity, today)
    return change


def add(db: Session, line_id: int, quantity: int, day: date) -> None:
    db.add(Delivery(line_id=line_id, delivered_on=day, quantity=quantity))
    db.flush()


# ---------- Materiales ----------


def amount(value: Decimal, unit: str = "") -> str:
    """«12,5 kg», «1 bolsa» o «3 galones»: sin ceros de sobra y con la unidad en su número."""
    text = f"{value:.2f}".rstrip("0").rstrip(".").replace(".", ",")
    if value != 1 and len(unit) > 2 and unit.isalpha():
        unit = f"{unit}s" if unit[-1] in "aeiou" else f"{unit[:-2]}ones" if unit.endswith("ón") else unit if unit.endswith("s") else f"{unit}es"
    return f"{text} {unit}".rstrip()


@dataclass
class Holding:
    """Un material con lo que hay y lo que ya tiene destino."""

    material: Material
    stock: Decimal = ZERO
    needs: list[Reservation] = field(default_factory=list)

    @property
    def reserved(self) -> Decimal:
        return sum((max(n.quantity - n.issued, ZERO) for n in self.needs), ZERO)

    def missing(self, incoming: Decimal) -> Decimal:
        """Lo que hay que pedir para cubrir las reservas y volver al mínimo."""
        return max(self.reserved + self.material.min_stock - self.stock - incoming, ZERO) if self.material.active else ZERO


def holdings(db: Session) -> list[Holding]:
    result = {m.id: Holding(m) for m in db.scalars(select(Material).order_by(Material.code))}
    for material_id, stock in db.execute(select(StockMove.material_id, func.sum(StockMove.quantity)).group_by(StockMove.material_id)):
        result[material_id].stock = stock
    for need in db.scalars(select(Reservation).order_by(Reservation.id)):
        result[need.material_id].needs.append(need)
    return list(result.values())


def material(db: Session, material_id: int) -> Material:
    found = db.get(Material, material_id)
    if found is None:
        raise not_found("ese material")
    return found


def stock(db: Session, material_id: int) -> Decimal:
    return db.scalar(select(func.coalesce(func.sum(StockMove.quantity), 0)).where(StockMove.material_id == material_id)) or ZERO


def moves(db: Session, material_id: int, limit: int = 50) -> list[StockMove]:
    return list(db.scalars(select(StockMove).where(StockMove.material_id == material_id).order_by(StockMove.id.desc()).limit(limit)))


def save_material(
    db: Session, user: Account, material_id: int | None, *, code: str, name: str, unit: str, place: str, min_stock: Decimal, active: bool,
) -> nucleo.Change:
    item = material(db, material_id) if material_id else None
    if db.scalar(select(Material.id).where(func.lower(Material.code) == code.lower(), Material.id != (material_id or 0))):
        raise RuleError(409, f"El código {code} ya es de otro material.")
    if item and item.unit != unit and moves(db, item.id, 1):
        raise RuleError(409, f"{item.code} ya tiene movimientos en {item.unit}: su unidad no se cambia. Crea otro material.")
    change = nucleo.record(db, user, "material", f"{code} {'corregido' if item else 'añadido'}.", area=AREA)
    if item is None:
        item = Material()
        db.add(item)
    item.code, item.name, item.unit, item.place, item.min_stock, item.active = code, name, unit, place, min_stock, active
    return change


def _reservation(db: Session, material_id: int, line_id: int) -> Reservation | None:
    return db.scalar(select(Reservation).where(Reservation.material_id == material_id, Reservation.line_id == line_id))


def set_need(db: Session, user: Account, material_id: int, line: Line, quantity: Decimal) -> nucleo.Change:
    """Cuánto necesita esa O.P.P. Puede ser más de lo que hay: la falta es lo que se pide a compras."""
    item, need = material(db, material_id), _reservation(db, material_id, line.id)
    if not item.active:
        raise RuleError(409, f"{item.code} está inactivo.")
    if line.status == "entregado":
        raise RuleError(409, f"{line.code} ya se entregó.")
    if need and quantity < need.issued:
        raise RuleError(409, f"A {line.code} ya se le entregaron {amount(need.issued, item.unit)}.")
    if not need and not quantity:
        raise RuleError(422, "Escribe cuánto necesita.")
    text = f"{item.code}: {amount(quantity, item.unit)} para {line.code}." if quantity else f"{item.code}: {line.code} ya no lo necesita."
    change = nucleo.record(db, user, "reserva", text, area=AREA)
    if not quantity:
        db.delete(need)
    elif need:
        need.quantity = quantity
    else:
        db.add(Reservation(material_id=material_id, line_id=line.id, quantity=quantity))
    return change


def release(db: Session, line_ids: Iterable[int]) -> None:
    """Suelta lo reservado que no llegó a salir. Lo ya entregado a planta se conserva anotado: si vuelve, es una entrada."""
    for need in db.scalars(select(Reservation).where(Reservation.line_id.in_(list(line_ids)))):
        if need.issued:
            need.quantity = min(need.quantity, need.issued)
        else:
            db.delete(need)


def move(
    db: Session, user: Account, now: datetime, material_id: int, *, kind: str, quantity: Decimal, line: Line | None = None, note: str = "",
) -> nucleo.Change:
    """Entrada, salida o conteo. En un conteo, `quantity` es lo que se contó."""
    item = material(db, material_id)
    if kind != "conteo" and not quantity:
        raise RuleError(422, "La cantidad tiene que ser mayor que cero.")
    if line and kind != "salida":
        raise RuleError(422, "Solo una salida va a una O.P.P.")
    if kind == "salida":
        _check_free(db, item, quantity, line)
    words = {"entrada": "entran", "salida": "salen", "conteo": "se contaron"}[kind]
    change = nucleo.record(db, user, "movimiento", f"{item.code}: {words} {amount(quantity, item.unit)}{f' para {line.code}' if line else ''}.", note, area=AREA)
    signed = {"entrada": quantity, "salida": -quantity, "conteo": quantity - stock(db, item.id)}[kind]
    post(db, user.name, now, item.id, kind, signed, line.id if line else None, note)
    if line and (need := _reservation(db, item.id, line.id)):
        need.issued += quantity
    return change


def _check_free(db: Session, item: Material, quantity: Decimal, line: Line | None) -> None:
    """Lo reservado para otras O.P.P. no se toca; quien tiene su reserva puede usarla."""
    held = next(h for h in holdings(db) if h.material.id == item.id)
    if quantity > held.stock:
        raise RuleError(409, f"Hay {amount(held.stock, item.unit)} de {item.code}: no pueden salir {amount(quantity)}.")
    own = next((max(n.quantity - n.issued, ZERO) for n in held.needs if line and n.line_id == line.id), ZERO)
    free = max(held.stock - (held.reserved - own), ZERO)
    if quantity > max(free, min(own, held.stock)):
        raise RuleError(409, f"De {item.code} quedan {amount(free, item.unit)} sin reservar para otras O.P.P.")


def post(db: Session, who: str, now: datetime, material_id: int, kind: str, signed: Decimal, line_id: int | None, note: str) -> None:
    db.add(StockMove(material_id=material_id, kind=kind, quantity=signed, line_id=line_id, at=now, who=who, note=note))
    db.flush()
