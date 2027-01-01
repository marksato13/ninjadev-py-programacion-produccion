"""Despacho e instalación: salidas, cuadrillas y trabajos en obra."""

from datetime import date
from typing import Annotated, Literal

from fastapi import APIRouter, Depends
from pydantic import BaseModel, ConfigDict, Field

from app import clock
from app.errors import RuleError
from app.modules.cuentas.service import Account
from app.modules.despacho import service as despacho
from app.modules.pedidos import service as pedidos
from app.modules.tablero import schemas as out

from ..comun import Id, done
from ..deps import Db, Writer, allow
from ..schemas import Code, Input, Line, Phone

router = APIRouter(prefix="/shipping", tags=["despacho e instalación"])

Reads = Annotated[Account, Depends(allow("instalaciones.ver"))]
Runs = Annotated[Account, Depends(allow("instalaciones.editar"))]
Key = Annotated[int, Field(ge=1, lt=2**31)]
Name = Annotated[Line, Field(max_length=120)]
Notes = Annotated[Line, Field(max_length=1000)]


class ShippableLineOut(BaseModel):
    code: str
    product: str
    quantity: int
    approved: int
    stored: int
    sent: int
    ready: int


class ShippableOut(BaseModel):
    order: str
    customer: str
    lines: list[ShippableLineOut]


class DispatchPlanIn(Input):
    planned_on: date
    address: Annotated[Line, Field(min_length=1, max_length=200)]
    receiver: Name = ""
    transport: Name = ""
    notes: Notes = ""


class DispatchLineIn(Input):
    line: Code
    quantity: Annotated[int, Field(ge=1, lt=1_000_000)]


class DispatchIn(DispatchPlanIn):
    order: Code
    lines: Annotated[list[DispatchLineIn], Field(min_length=1, max_length=100)]


class DispatchLineOut(BaseModel):
    code: str
    product: str
    quantity: int


class DispatchOut(BaseModel):
    id: int
    number: str
    order: str
    customer: str
    planned_on: date
    late: bool
    address: str
    receiver: str
    transport: str
    notes: str
    status: Literal["programado", "en_ruta", "entregado", "anulado"]
    reason: str
    delivered_on: date | None
    received_by: str
    installation: str | None
    lines: list[DispatchLineOut]


class DispatchStatusIn(Input):
    status: Literal["en_ruta", "entregado", "anulado"]
    text: Annotated[Line, Field(max_length=300)] = ""
    """Quién recibió, o por qué se anula."""


class CrewIn(Input):
    name: Annotated[Line, Field(min_length=1, max_length=80)]
    lead: Name = ""
    phone: Phone = ""
    active: bool = True


class CrewOut(BaseModel):
    model_config = ConfigDict(from_attributes=True)
    id: int
    name: str
    lead: str
    phone: str
    active: bool


class InstallationPlanIn(Input):
    crew: Key
    starts_on: date
    ends_on: date
    notes: Notes = ""


class InstallationIn(InstallationPlanIn):
    dispatch: Key


class InstallationOut(BaseModel):
    id: int
    number: str
    dispatch: str
    dispatch_status: Literal["programado", "en_ruta", "entregado", "anulado"]
    order: str
    customer: str
    address: str
    crew: str
    crew_id: int
    starts_on: date
    ends_on: date
    late: bool
    status: Literal["programada", "en_curso", "terminada", "anulada"]
    reason: str
    notes: str
    finished_on: date | None
    accepted_by: str


class InstallationStatusIn(Input):
    status: Literal["en_curso", "terminada", "anulada"]
    text: Annotated[Line, Field(max_length=300)] = ""
    """Quién dio la conformidad, o por qué se anula."""


@router.get("/ready")
def ready(db: Db, user: Reads) -> list[ShippableOut]:
    """Los pedidos con algo que ya puede salir."""
    lines: dict[str, list[ShippableLineOut]] = {}
    for o in despacho.outgoing(db):
        lines.setdefault(o.line.order, []).append(ShippableLineOut(
            code=o.line.code, product=o.line.product, quantity=o.line.quantity, approved=o.approved, stored=o.stored, sent=o.taken, ready=o.ready,
        ))
    return [ShippableOut(order=o.number, customer=o.customer, lines=lines[o.number]) for o in pedidos.orders(db) if any(l.ready for l in lines.get(o.number, []))]


@router.get("/dispatches")
def dispatches(db: Db, user: Reads) -> list[DispatchOut]:
    today = clock.now().date()
    orders = {o.id: o for o in pedidos.orders(db)}
    lines = {l.id: l for l in pedidos.lines(db, cancelled=True)}
    works = {i.dispatch_id: i.number for i in despacho.installations(db) if i.status != "anulada"}
    return [
        DispatchOut(
            id=d.id, number=d.number, order=orders[d.order_id].number, customer=orders[d.order_id].customer, planned_on=d.planned_on,
            late=d.status in ("programado", "en_ruta") and d.planned_on < today, address=d.address, receiver=d.receiver, transport=d.transport, notes=d.notes,
            status=d.status, reason=d.reason, delivered_on=d.delivered_on, received_by=d.received_by, installation=works.get(d.id),
            lines=[DispatchLineOut(code=lines[l.line_id].code, product=lines[l.line_id].product, quantity=l.quantity) for l in d.lines],
        )
        for d in despacho.dispatches(db)
    ]


@router.post("/dispatches", status_code=201)
def plan(data: DispatchIn, db: Writer, user: Runs) -> out.ChangeOut:
    lines = {l.line: l.quantity for l in data.lines}
    if len(lines) < len(data.lines):
        raise RuleError(422, "Una O.P.P. aparece dos veces.")
    return done(db, user, despacho.plan(db, user, clock.now().date(), **data.model_dump(exclude={"lines"}), lines=lines))


@router.put("/dispatches/{dispatch}")
def edit(dispatch: Id, data: DispatchPlanIn, db: Writer, user: Runs) -> out.ChangeOut:
    return done(db, user, despacho.move_plan(db, user, clock.now().date(), dispatch, **data.model_dump()))


@router.put("/dispatches/{dispatch}/status")
def advance(dispatch: Id, data: DispatchStatusIn, db: Writer, user: Runs) -> out.ChangeOut:
    return done(db, user, despacho.advance(db, user, clock.now().date(), dispatch, data.status, data.text))


@router.get("/crews")
def crews(db: Db, user: Reads) -> list[CrewOut]:
    return [CrewOut.model_validate(c) for c in despacho.crews(db)]


@router.post("/crews", status_code=201)
def add_crew(data: CrewIn, db: Writer, user: Runs) -> out.ChangeOut:
    return done(db, user, despacho.save_crew(db, user, None, **data.model_dump()))


@router.put("/crews/{crew}")
def edit_crew(crew: Id, data: CrewIn, db: Writer, user: Runs) -> out.ChangeOut:
    return done(db, user, despacho.save_crew(db, user, crew, **data.model_dump()))


@router.get("/installations")
def installations(db: Db, user: Reads) -> list[InstallationOut]:
    today = clock.now().date()
    orders = {o.id: o for o in pedidos.orders(db)}
    return [
        InstallationOut(
            id=i.id, number=i.number, dispatch=i.dispatch.number, dispatch_status=i.dispatch.status, order=orders[i.dispatch.order_id].number,
            customer=orders[i.dispatch.order_id].customer, address=i.dispatch.address, crew=i.crew.name, crew_id=i.crew_id, starts_on=i.starts_on, ends_on=i.ends_on,
            late=(i.status == "programada" and i.starts_on < today) or (i.status == "en_curso" and i.ends_on < today),
            status=i.status, reason=i.reason, notes=i.notes, finished_on=i.finished_on, accepted_by=i.accepted_by,
        )
        for i in despacho.installations(db)
    ]


@router.post("/installations", status_code=201)
def schedule(data: InstallationIn, db: Writer, user: Runs) -> out.ChangeOut:
    return done(db, user, despacho.schedule(
        db, user, clock.now().date(), dispatch_id=data.dispatch, crew_id=data.crew, starts_on=data.starts_on, ends_on=data.ends_on, notes=data.notes,
    ))


@router.put("/installations/{installation}")
def reschedule(installation: Id, data: InstallationPlanIn, db: Writer, user: Runs) -> out.ChangeOut:
    return done(db, user, despacho.reschedule(
        db, user, clock.now().date(), installation, crew_id=data.crew, starts_on=data.starts_on, ends_on=data.ends_on, notes=data.notes,
    ))


@router.put("/installations/{installation}/status")
def work(installation: Id, data: InstallationStatusIn, db: Writer, user: Runs) -> out.ChangeOut:
    return done(db, user, despacho.work(db, user, clock.now().date(), installation, data.status, data.text))
