from collections.abc import Iterable
from dataclasses import dataclass
from datetime import date

from sqlalchemy import select
from sqlalchemy.orm import Session

from app.errors import RuleError, not_found

from .models import CustomerOrder, OrderLine

Order = CustomerOrder


@dataclass(frozen=True)
class Line:
    id: int
    code: str
    order: str
    product: str
    quantity: int
    family_id: int
    status: str
    commercial: date
    planned: date
    high: bool


@dataclass(frozen=True)
class NewLine:
    code: str
    product: str
    quantity: int
    family_id: int


def lines(db: Session, *, cancelled: bool = False) -> list[Line]:
    """Las O.P.P. vivas. Con `cancelled`, también las de pedidos anulados: hace falta para nombrar lo que ya se registró con ellas."""
    query = select(OrderLine, CustomerOrder).join(CustomerOrder, CustomerOrder.id == OrderLine.order_id)
    if not cancelled:
        query = query.where(CustomerOrder.cancelled_on.is_(None))
    rows = db.execute(query.order_by(CustomerOrder.id, OrderLine.id))
    return [
        Line(
            id=l.id, code=l.code, order=o.number, product=l.product, quantity=l.quantity, family_id=l.family_id,
            status=l.status, commercial=l.commercial_date or o.commercial_date, planned=l.planned_date or o.planned_date,
            high=o.priority == "alta",
        )
        for l, o in rows
    ]


def line(db: Session, code: str) -> Line:
    found = next((l for l in lines(db) if l.code == code), None)
    if found is None:
        raise not_found(f"la O.P.P. «{code}»")
    return found


def orders(db: Session) -> list[Order]:
    """Todos, también los anulados: su número sigue ocupado."""
    return list(db.scalars(select(CustomerOrder).order_by(CustomerOrder.id)))


def register(
    db: Session, *, number: str, quote: str, customer: str, priority: str, commercial: date, planned: date,
    new_lines: Iterable[NewLine],
) -> dict[str, int]:
    """Guarda el pedido con una O.P.P. por línea (RF-02, RN-06). Devuelve el identificador de cada una."""
    new_lines = list(new_lines)
    if db.scalar(select(CustomerOrder.id).where(CustomerOrder.number == number)):
        raise RuleError(409, f"{number} ya está registrado.")
    codes = [l.code for l in new_lines]
    if len(set(codes)) < len(codes):
        raise RuleError(422, "Hay una O.P.P. repetida en el pedido.")
    if taken := db.scalar(select(OrderLine.code).where(OrderLine.code.in_(codes))):
        raise RuleError(409, f"{taken} ya existe en otro pedido.")
    order = CustomerOrder(
        number=number, quote=quote, customer=customer, priority=priority, commercial_date=commercial, planned_date=planned,
    )
    db.add(order)
    db.flush()
    rows = [OrderLine(order_id=order.id, code=l.code, product=l.product, quantity=l.quantity, family_id=l.family_id) for l in new_lines]
    for row in rows:
        db.add(row)
        db.flush()
    return {row.code: row.id for row in rows}


@dataclass(frozen=True)
class LineEdit:
    """Lo que cambia de una O.P.P. Vacío es que se queda como está."""

    code: str
    product: str | None = None
    commercial: date | None = None
    planned: date | None = None


def edit(
    db: Session, number: str, *, quote: str | None, customer: str | None, priority: str | None, line_edits: Iterable[LineEdit],
) -> None:
    """Corrige un pedido ya registrado (RN-07). La cantidad no: de ella salen los minutos programados."""
    order = db.scalar(select(CustomerOrder).where(CustomerOrder.number == number))
    if order is None:
        raise not_found(f"el pedido «{number}»")
    if quote is not None:
        order.quote = quote
    if customer is not None:
        order.customer = customer
    if priority is not None:
        order.priority = priority
    rows = {l.code: l for l in db.scalars(select(OrderLine).where(OrderLine.order_id == order.id))}
    for change in line_edits:
        row = rows.get(change.code)
        if row is None:
            raise not_found(f"la O.P.P. «{change.code}» en {number}")
        if change.product is not None:
            row.product = change.product
        if change.commercial is not None:
            row.commercial_date = change.commercial if change.commercial != order.commercial_date else None
        if change.planned is not None:
            row.planned_date = change.planned if change.planned != order.planned_date else None


def cancel(db: Session, number: str, reason: str, today: date) -> None:
    order = db.scalars(select(CustomerOrder).where(CustomerOrder.number == number)).one()
    order.cancelled_on, order.cancel_reason = today, reason


def set_status(db: Session, line_id: int, *, started: bool, finished: bool, delivered: int) -> None:
    """RN-08: pendiente, en proceso, culminado (producción terminó) y entregado (todo pasó a almacén)."""
    row = db.get_one(OrderLine, line_id)
    if delivered >= row.quantity:
        row.status = "entregado"
    elif finished:
        row.status = "culminado"
    else:
        row.status = "en_proceso" if started or delivered else "pendiente"


def give_priority(db: Session, line_id: int) -> None:
    db.get_one(CustomerOrder, db.get_one(OrderLine, line_id).order_id).priority = "alta"


def set_planned(db: Session, line_id: int, planned: date) -> None:
    db.get_one(OrderLine, line_id).planned_date = planned


def set_dates(db: Session, line_id: int, commercial: date, planned: date) -> None:
    """Fechas propias de una línea, cuando no son las del pedido."""
    row = db.get_one(OrderLine, line_id)
    row.commercial_date, row.planned_date = commercial, planned
