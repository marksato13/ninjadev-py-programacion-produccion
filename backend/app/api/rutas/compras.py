"""Compras: proveedores, requerimientos y órdenes."""

from datetime import date, datetime
from decimal import Decimal
from typing import Annotated, Literal

from fastapi import APIRouter, Depends
from pydantic import BaseModel, ConfigDict, Field

from app import clock
from app.modules.almacen import service as almacen
from app.modules.compras import service as compras
from app.modules.cuentas.service import Account
from app.modules.tablero import schemas as out

from ..comun import Id, done
from ..deps import Db, Writer, allow
from ..schemas import Email, Input, Line, Phone

router = APIRouter(prefix="/purchases", tags=["compras"])

Reads = Annotated[Account, Depends(allow("compras.ver"))]
Asks = Annotated[Account, Depends(allow("compras.pedir", "compras.editar"))]
Buys = Annotated[Account, Depends(allow("compras.editar"))]
Receives = Annotated[Account, Depends(allow("compras.editar", "almacen.editar"))]
Quantity = Annotated[Decimal, Field(gt=0, lt=10_000_000, decimal_places=2)]
Reason = Annotated[Line, Field(min_length=1, max_length=300)]
Key = Annotated[int, Field(ge=1, lt=2**31)]


class SupplierIn(Input):
    name: Annotated[Line, Field(min_length=1, max_length=160)]
    supplies: Annotated[Line, Field(max_length=200)] = ""
    contact: Annotated[Line, Field(max_length=120)] = ""
    email: Email = ""
    phone: Phone = ""
    active: bool = True


class SupplierOut(BaseModel):
    model_config = ConfigDict(from_attributes=True)
    id: int
    name: str
    supplies: str
    contact: str
    email: str
    phone: str
    active: bool


class PurchaseRequestIn(Input):
    material: Key
    quantity: Quantity
    needed_by: date | None = None
    note: Annotated[Line, Field(max_length=200)] = ""


class PurchaseRequestOut(BaseModel):
    id: int
    material_id: int
    code: str
    material: str
    unit: str
    quantity: float
    needed_by: date | None
    note: str
    who: str
    asked_at: datetime
    status: Literal["pendiente", "en_orden", "atendido", "rechazado"]
    reason: str
    order: str | None


class AnswerIn(Input):
    status: Literal["pendiente", "rechazado"]
    reason: Annotated[Line, Field(max_length=300)] = ""


class PurchaseLineIn(Input):
    material: Key
    quantity: Quantity
    unit_price: Annotated[Decimal, Field(ge=0, lt=10_000_000, decimal_places=2)]


class PurchaseIn(Input):
    supplier: Key
    expected_on: date
    notes: Annotated[Line, Field(max_length=1000)] = ""
    lines: Annotated[list[PurchaseLineIn], Field(min_length=1, max_length=100)]
    requests: Annotated[list[Key], Field(max_length=200)] = []


class PurchaseLineOut(BaseModel):
    id: int
    code: str
    material: str
    unit: str
    quantity: float
    received: float
    unit_price: float


class PurchaseOut(BaseModel):
    id: int
    number: str
    supplier: str
    created_on: date
    expected_on: date
    late: bool
    status: Literal["emitida", "parcial", "recibida", "anulada"]
    reason: str
    notes: str
    total: float
    """Sin impuesto."""
    lines: list[PurchaseLineOut]


class ArrivalIn(Input):
    line: Key
    quantity: Quantity


class ReceiptIn(Input):
    lines: Annotated[list[ArrivalIn], Field(min_length=1, max_length=100)]
    note: Annotated[Line, Field(max_length=200)] = ""


class CloseIn(Input):
    status: Literal["anulada", "recibida"]
    reason: Reason


@router.get("/suppliers")
def suppliers(db: Db, user: Reads) -> list[SupplierOut]:
    return [SupplierOut.model_validate(s) for s in compras.suppliers(db)]


@router.post("/suppliers", status_code=201)
def add_supplier(data: SupplierIn, db: Writer, user: Buys) -> out.ChangeOut:
    return done(db, user, compras.save_supplier(db, user, None, **data.model_dump()))


@router.put("/suppliers/{supplier}")
def edit_supplier(supplier: Id, data: SupplierIn, db: Writer, user: Buys) -> out.ChangeOut:
    return done(db, user, compras.save_supplier(db, user, supplier, **data.model_dump()))


@router.get("/requests")
def requests(db: Db, user: Reads) -> list[PurchaseRequestOut]:
    materials = {h.material.id: h.material for h in almacen.holdings(db)}
    numbers = {l.id: o.number for o in compras.orders(db) for l in o.lines}
    return [
        PurchaseRequestOut(
            id=r.id, material_id=r.material_id, code=materials[r.material_id].code, material=materials[r.material_id].name, unit=materials[r.material_id].unit,
            quantity=float(r.quantity), needed_by=r.needed_by, note=r.note, who=r.who, asked_at=r.asked_at, status=r.status, reason=r.reason,
            order=numbers.get(r.purchase_line_id),
        )
        for r in compras.requests(db)
    ]


@router.post("/requests", status_code=201)
def ask(data: PurchaseRequestIn, db: Writer, user: Asks) -> out.ChangeOut:
    return done(db, user, compras.ask(db, user, clock.now(), material_id=data.material, quantity=data.quantity, needed_by=data.needed_by, note=data.note))


@router.put("/requests/{request}/status")
def answer(request: Id, data: AnswerIn, db: Writer, user: Buys) -> out.ChangeOut:
    return done(db, user, compras.answer(db, user, request, data.status, data.reason))


@router.get("/orders")
def orders(db: Db, user: Reads) -> list[PurchaseOut]:
    today = clock.now().date()
    materials = {h.material.id: h.material for h in almacen.holdings(db)}
    result = []
    for o in compras.orders(db):
        lines = [
            PurchaseLineOut(
                id=l.id, code=materials[l.material_id].code, material=materials[l.material_id].name, unit=materials[l.material_id].unit,
                quantity=float(l.quantity), received=float(compras.received(l)), unit_price=float(l.unit_price),
            )
            for l in o.lines
        ]
        result.append(PurchaseOut(
            id=o.id, number=o.number, supplier=o.supplier.name, created_on=o.created_on, expected_on=o.expected_on, late=o.status == "emitida" and o.expected_on < today,
            status="parcial" if o.status == "emitida" and any(l.received for l in lines) else o.status, reason=o.reason, notes=o.notes,
            total=float(sum((l.quantity * l.unit_price for l in o.lines), Decimal(0)).quantize(Decimal("0.01"))), lines=lines,
        ))
    return result


@router.post("/orders", status_code=201)
def issue(data: PurchaseIn, db: Writer, user: Buys) -> out.ChangeOut:
    lines = [compras.NewLine(l.material, l.quantity, l.unit_price) for l in data.lines]
    return done(db, user, compras.issue(
        db, user, clock.now().date(), supplier_id=data.supplier, expected_on=data.expected_on, notes=data.notes, lines=lines, request_ids=data.requests,
    ))


@router.post("/orders/{order}/receipts", status_code=201)
def receive(order: Id, data: ReceiptIn, db: Writer, user: Receives) -> out.ChangeOut:
    arrived: dict[int, Decimal] = {}
    for l in data.lines:
        arrived[l.line] = arrived.get(l.line, Decimal(0)) + l.quantity
    return done(db, user, compras.receive(db, user, clock.now(), order, arrived, data.note))


@router.put("/orders/{order}/status")
def finish(order: Id, data: CloseIn, db: Writer, user: Buys) -> out.ChangeOut:
    act = compras.cancel if data.status == "anulada" else compras.close
    return done(db, user, act(db, user, order, data.reason))
