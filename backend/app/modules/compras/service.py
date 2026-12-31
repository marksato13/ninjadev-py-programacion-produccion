"""Compras: proveedores, requerimientos, órdenes y lo que llega de ellas."""

from collections.abc import Iterable, Mapping, Sequence
from dataclasses import dataclass
from datetime import date, datetime
from decimal import Decimal

from sqlalchemy import func, select
from sqlalchemy.orm import Session

from app.errors import RuleError, not_found
from app.modules.almacen import service as almacen
from app.modules.cuentas.service import Account
from app.modules.nucleo import service as nucleo

from .models import PurchaseLine, PurchaseOrder, PurchaseRequest, Receipt, Supplier

AREA = "compras"
ZERO = Decimal(0)


# ---------- Proveedores ----------


def suppliers(db: Session) -> list[Supplier]:
    return list(db.scalars(select(Supplier).order_by(Supplier.name)))


def supplier(db: Session, supplier_id: int) -> Supplier:
    found = db.get(Supplier, supplier_id)
    if found is None:
        raise not_found("ese proveedor")
    return found


def save_supplier(db: Session, user: Account, supplier_id: int | None, *, name: str, supplies: str, contact: str, email: str, phone: str, active: bool) -> nucleo.Change:
    item = supplier(db, supplier_id) if supplier_id else None
    if db.scalar(select(Supplier.id).where(func.lower(Supplier.name) == name.lower(), Supplier.id != (supplier_id or 0))):
        raise RuleError(409, "Ya hay un proveedor con ese nombre.")
    change = nucleo.record(db, user, "proveedor", "Proveedor corregido." if item else "Proveedor añadido.", area=AREA)
    if item is None:
        item = Supplier()
        db.add(item)
    item.name, item.supplies, item.contact, item.email, item.phone, item.active = name, supplies, contact, email, phone, active
    return change


# ---------- Requerimientos ----------


def requests(db: Session) -> list[PurchaseRequest]:
    return list(db.scalars(select(PurchaseRequest).order_by(PurchaseRequest.id.desc())))


def request(db: Session, request_id: int) -> PurchaseRequest:
    found = db.get(PurchaseRequest, request_id)
    if found is None:
        raise not_found("ese requerimiento")
    return found


def ask(db: Session, user: Account, now: datetime, *, material_id: int, quantity: Decimal, needed_by: date | None, note: str) -> nucleo.Change:
    material = almacen.material(db, material_id)
    if not material.active:
        raise RuleError(409, f"{material.code} está inactivo.")
    if needed_by and needed_by < now.date():
        raise RuleError(422, "La fecha en que se necesita ya pasó.")
    change = nucleo.record(db, user, "requerimiento", f"Se pidieron {almacen.amount(quantity, material.unit)} de {material.code}.", note, area=AREA)
    db.add(PurchaseRequest(material_id=material_id, quantity=quantity, needed_by=needed_by, note=note, who=user.name, asked_at=now))
    return change


def answer(db: Session, user: Account, request_id: int, status: str, reason: str) -> nucleo.Change:
    """Rechazar uno pendiente, o recuperar uno rechazado."""
    item = request(db, request_id)
    if {status, item.status} != {"pendiente", "rechazado"}:
        raise RuleError(409, "Ese requerimiento ya cambió. Mira cómo está ahora.")
    if status == "rechazado" and not reason:
        raise RuleError(422, "Escribe por qué se rechaza.")
    code = almacen.material(db, item.material_id).code
    change = nucleo.record(db, user, "requerimiento", f"{code}: requerimiento {'rechazado' if status == 'rechazado' else 'recuperado'}.", reason, area=AREA)
    item.status, item.reason = status, reason if status == "rechazado" else ""
    return change


# ---------- Órdenes ----------


@dataclass(frozen=True)
class NewLine:
    material_id: int
    quantity: Decimal
    unit_price: Decimal


def received(line: PurchaseLine) -> Decimal:
    return sum((r.quantity for r in line.receipts), ZERO)


def orders(db: Session) -> list[PurchaseOrder]:
    return list(db.scalars(select(PurchaseOrder).order_by(PurchaseOrder.id.desc())))


def order(db: Session, order_id: int) -> PurchaseOrder:
    found = db.get(PurchaseOrder, order_id)
    if found is None:
        raise not_found("esa orden de compra")
    return found


def incoming(db: Session) -> dict[int, Decimal]:
    """Por material, lo pedido a proveedores que todavía no llega."""
    result: dict[int, Decimal] = {}
    for item in db.scalars(select(PurchaseOrder).where(PurchaseOrder.status == "emitida")):
        for line in item.lines:
            result[line.material_id] = result.get(line.material_id, ZERO) + max(line.quantity - received(line), ZERO)
    return result


def issue(
    db: Session, user: Account, today: date, *, supplier_id: int, expected_on: date, notes: str, lines: Sequence[NewLine], request_ids: Iterable[int],
) -> nucleo.Change:
    """Emite la orden y deja en ella los requerimientos que cubre."""
    seller = supplier(db, supplier_id)
    if not seller.active:
        raise RuleError(409, "Ese proveedor está inactivo.")
    if expected_on < today:
        raise RuleError(422, "La fecha de llegada ya pasó.")
    if len({l.material_id for l in lines}) < len(lines):
        raise RuleError(422, "Un material aparece dos veces. Junta sus cantidades en una línea.")
    for line in lines:
        if not almacen.material(db, line.material_id).active:
            raise RuleError(409, f"{almacen.material(db, line.material_id).code} está inactivo.")
    asked = [request(db, i) for i in sorted(set(request_ids))]
    if any(r.status != "pendiente" for r in asked):
        raise RuleError(409, "Uno de los requerimientos ya está en otra orden o se rechazó.")
    if any(r.material_id not in {l.material_id for l in lines} for r in asked):
        raise RuleError(422, "Un requerimiento pide un material que no está en la orden.")
    number = f"OC-{(db.scalar(select(func.max(PurchaseOrder.id))) or 0) + 1:04d}"
    change = nucleo.record(db, user, "orden_compra", f"{number} emitida.", area=AREA)
    item = PurchaseOrder(number=number, supplier_id=supplier_id, created_on=today, expected_on=expected_on, notes=notes)
    item.lines = [PurchaseLine(material_id=l.material_id, quantity=l.quantity, unit_price=l.unit_price) for l in lines]
    db.add(item)
    db.flush()
    line_of = {l.material_id: l.id for l in item.lines}
    for r in asked:
        r.status, r.purchase_line_id = "en_orden", line_of[r.material_id]
    return change


def _open(db: Session, order_id: int) -> PurchaseOrder:
    item = order(db, order_id)
    if item.status != "emitida":
        raise RuleError(409, f"{item.number} ya está {item.status}.")
    return item


def _covered(db: Session, item: PurchaseOrder) -> list[PurchaseRequest]:
    return list(db.scalars(select(PurchaseRequest).where(PurchaseRequest.purchase_line_id.in_([l.id for l in item.lines]))))


def cancel(db: Session, user: Account, order_id: int, reason: str) -> nucleo.Change:
    """Solo si no llegó nada. Sus requerimientos vuelven a estar pendientes."""
    item = _open(db, order_id)
    if any(l.receipts for l in item.lines):
        raise RuleError(409, f"De {item.number} ya llegó algo. Ciérrala en vez de anularla.")
    change = nucleo.record(db, user, "orden_compra", f"{item.number} anulada.", reason, area=AREA)
    item.status, item.reason = "anulada", reason
    for r in _covered(db, item):
        r.status, r.purchase_line_id = "pendiente", None
    return change


def receive(db: Session, user: Account, now: datetime, order_id: int, arrived: Mapping[int, Decimal], note: str) -> nucleo.Change:
    """Anota lo que llegó y lo mete en almacén, en el mismo cambio."""
    item = _open(db, order_id)
    lines = {l.id: l for l in item.lines}
    if not arrived or set(arrived) - set(lines):
        raise RuleError(422, "Escribe cuánto llegó de alguna línea de esta orden.")
    for line_id, quantity in arrived.items():
        missing = lines[line_id].quantity - received(lines[line_id])
        if quantity > missing:
            material = almacen.material(db, lines[line_id].material_id)
            raise RuleError(409, f"De {material.code} faltan por llegar {almacen.amount(missing, material.unit)}.")
    change = nucleo.record(db, user, "recepcion", f"{item.number}: llegó material de {len(arrived)} {'línea' if len(arrived) == 1 else 'líneas'}.", note, area=AREA)
    for line_id, quantity in arrived.items():
        lines[line_id].receipts.append(Receipt(quantity=quantity, received_on=now.date(), note=note))
        almacen.post(db, user.name, now, lines[line_id].material_id, "entrada", quantity, None, f"{item.number}{f'. {note}' if note else ''}")
    if all(received(l) == l.quantity for l in item.lines):
        _finish(db, item)
    return change


def close(db: Session, user: Account, order_id: int, reason: str) -> nucleo.Change:
    """Lo que falta ya no va a llegar."""
    item = _open(db, order_id)
    if not any(l.receipts for l in item.lines):
        raise RuleError(409, f"De {item.number} no llegó nada. Anúlala.")
    change = nucleo.record(db, user, "orden_compra", f"{item.number} cerrada con material pendiente.", reason, area=AREA)
    item.reason = reason
    _finish(db, item)
    return change


def _finish(db: Session, item: PurchaseOrder) -> None:
    item.status = "recibida"
    for r in _covered(db, item):
        r.status = "atendido"
