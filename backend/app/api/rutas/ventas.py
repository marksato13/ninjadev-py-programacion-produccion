"""Ventas."""

from datetime import date, datetime
from decimal import Decimal
from typing import Annotated, Literal

from fastapi import APIRouter, Depends
from pydantic import BaseModel, ConfigDict, Field

from app import clock
from app.modules.cuentas.service import Account
from app.modules.pedidos import service as pedidos
from app.modules.tablero import schemas as out
from app.modules.ventas import service as ventas

from ..comun import Id, done
from ..deps import Db, Writer, allow
from ..schemas import Email, Input, Line, Phone

router = APIRouter(prefix="/sales", tags=["ventas"])
Reads = Annotated[Account, Depends(allow("ventas.ver"))]
Sells = Annotated[Account, Depends(allow("ventas.editar"))]
Plans = Annotated[Account, Depends(allow("produccion.editar"))]


class RequestOut(BaseModel):
    model_config = ConfigDict(from_attributes=True)
    id: int
    received_at: datetime
    name: str
    company: str
    email: str
    phone: str
    product: str
    message: str
    status: Literal["nueva", "en_curso", "cotizada", "descartada"]
    reason: str


class StatusIn(Input):
    status: Literal["nueva", "en_curso", "descartada"]
    reason: Annotated[Line, Field(max_length=300)] = ""


@router.get("/requests")
def requests(db: Db, user: Reads) -> list[RequestOut]:
    return [RequestOut.model_validate(r) for r in ventas.requests(db)]


@router.put("/requests/{request}/status")
def set_status(request: Id, data: StatusIn, db: Writer, user: Sells) -> out.ChangeOut:
    return done(db, user, ventas.set_status(db, user, request, data.status, data.reason))


# ---------- Clientes ----------


class ContactOut(BaseModel):
    model_config = ConfigDict(from_attributes=True)
    id: int
    name: str
    job: str
    email: str
    phone: str


class CustomerOut(BaseModel):
    model_config = ConfigDict(from_attributes=True)
    id: int
    name: str
    address: str
    notes: str
    active: bool
    contacts: list[ContactOut]


class CustomerIn(Input):
    name: Annotated[Line, Field(min_length=1, max_length=160)]
    address: Annotated[Line, Field(max_length=200)] = ""
    notes: Annotated[Line, Field(max_length=1000)] = ""
    active: bool = True


class ContactIn(Input):
    name: Annotated[Line, Field(min_length=1, max_length=120)]
    job: Annotated[Line, Field(max_length=80)] = ""
    email: Email = ""
    phone: Phone = ""


@router.get("/customers")
def customers(db: Db, user: Reads) -> list[CustomerOut]:
    return [CustomerOut.model_validate(c) for c in ventas.customers(db)]


@router.post("/customers", status_code=201)
def add_customer(data: CustomerIn, db: Writer, user: Sells) -> out.ChangeOut:
    return done(db, user, ventas.save_customer(db, user, None, **data.model_dump()))


@router.put("/customers/{customer}")
def edit_customer(customer: Id, data: CustomerIn, db: Writer, user: Sells) -> out.ChangeOut:
    return done(db, user, ventas.save_customer(db, user, customer, **data.model_dump()))


@router.post("/customers/{customer}/contacts", status_code=201)
def add_contact(customer: Id, data: ContactIn, db: Writer, user: Sells) -> out.ChangeOut:
    return done(db, user, ventas.save_contact(db, user, customer, None, **data.model_dump()))


@router.put("/customers/{customer}/contacts/{contact}")
def edit_contact(customer: Id, contact: Id, data: ContactIn, db: Writer, user: Sells) -> out.ChangeOut:
    return done(db, user, ventas.save_contact(db, user, customer, contact, **data.model_dump()))


@router.delete("/customers/{customer}/contacts/{contact}")
def delete_contact(customer: Id, contact: Id, db: Writer, user: Sells) -> out.ChangeOut:
    return done(db, user, ventas.delete_contact(db, user, customer, contact))


# ---------- Cotizaciones ----------


class QuoteLineOut(BaseModel):
    model_config = ConfigDict(from_attributes=True)
    product: str
    quantity: int
    unit_price: float


class QuoteOut(BaseModel):
    id: int
    number: str
    customer: str
    customer_id: int
    request_id: int | None
    created_on: date
    valid_until: date
    expired: bool
    delivery_days: int | None
    tax_pct: float
    status: Literal["borrador", "enviada", "aceptada", "rechazada", "pedido"]
    reason: str
    notes: str
    order: str | None
    order_cancelled: bool
    lines: list[QuoteLineOut]
    subtotal: float
    tax: float
    total: float


class QuoteLineIn(Input):
    product: Annotated[Line, Field(min_length=1, max_length=200)]
    quantity: Annotated[int, Field(gt=0, lt=1_000_000)]
    unit_price: Annotated[Decimal, Field(ge=0, lt=10_000_000, decimal_places=2)]


class QuoteIn(Input):
    customer: Annotated[int, Field(ge=1, lt=2**31)] | None = None
    new_customer: Annotated[Line, Field(max_length=160)] = ""
    """Nombre de un cliente que todavía no está en la lista."""
    request: Annotated[int, Field(ge=1, lt=2**31)] | None = None
    valid_until: date
    delivery_days: Annotated[int, Field(ge=1, le=365)] | None = None
    notes: Annotated[Line, Field(max_length=1000)] = ""
    lines: Annotated[list[QuoteLineIn], Field(min_length=1, max_length=100)]


class QuoteStatusIn(Input):
    status: Literal["borrador", "enviada", "aceptada", "rechazada"]
    reason: Annotated[Line, Field(max_length=300)] = ""


class ReadyLineOut(BaseModel):
    model_config = ConfigDict(from_attributes=True)
    product: str
    quantity: int


class ReadyOut(BaseModel):
    """Lo que planificación necesita de una cotización aceptada: sin precios."""

    number: str
    customer: str
    delivery_days: int | None
    notes: str
    lines: list[ReadyLineOut]


@router.get("/quotes")
def quotes(db: Db, user: Reads) -> list[QuoteOut]:
    today = clock.now().date()
    orders = {o.id: o for o in pedidos.orders(db)}
    result = []
    for q in ventas.quotes(db):
        sums, order = ventas.totals(q), orders.get(q.order_id)
        result.append(QuoteOut(
            id=q.id, number=q.number, customer=q.customer.name, customer_id=q.customer_id, request_id=q.request_id, created_on=q.created_on,
            valid_until=q.valid_until, expired=q.status in ("borrador", "enviada") and q.valid_until < today, delivery_days=q.delivery_days,
            tax_pct=float(q.tax_pct), status=q.status, reason=q.reason, notes=q.notes, order=order.number if order else None, order_cancelled=bool(order and order.cancelled_on),
            lines=[QuoteLineOut.model_validate(l) for l in q.lines], subtotal=float(sums.subtotal), tax=float(sums.tax), total=float(sums.total),
        ))
    return result


def _quote(data: QuoteIn) -> dict[str, object]:
    return {
        "customer_id": data.customer, "new_customer": data.new_customer, "request_id": data.request, "valid_until": data.valid_until, "delivery_days": data.delivery_days, "notes": data.notes,
        "lines": [ventas.NewQuoteLine(l.product, l.quantity, l.unit_price) for l in data.lines],
    }


@router.post("/quotes", status_code=201)
def add_quote(data: QuoteIn, db: Writer, user: Sells) -> out.ChangeOut:
    return done(db, user, ventas.save_quote(db, user, clock.now().date(), None, **_quote(data)))


@router.put("/quotes/{quote}")
def edit_quote(quote: Id, data: QuoteIn, db: Writer, user: Sells) -> out.ChangeOut:
    return done(db, user, ventas.save_quote(db, user, clock.now().date(), quote, **_quote(data)))


@router.put("/quotes/{quote}/status")
def set_quote_status(quote: Id, data: QuoteStatusIn, db: Writer, user: Sells) -> out.ChangeOut:
    return done(db, user, ventas.set_quote_status(db, user, clock.now().date(), quote, data.status, data.reason))


@router.get("/ready")
def ready(db: Db, user: Plans) -> list[ReadyOut]:
    return [
        ReadyOut(number=q.number, customer=q.customer.name, delivery_days=q.delivery_days, notes=q.notes, lines=[ReadyLineOut.model_validate(l) for l in q.lines])
        for q in ventas.accepted(db)
    ]
