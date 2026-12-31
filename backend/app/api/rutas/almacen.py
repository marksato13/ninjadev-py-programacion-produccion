"""Almacén: materiales, movimientos y lo que necesita cada O.P.P. Las entregas de producto terminado van en `produccion`."""

from datetime import datetime
from decimal import Decimal
from typing import Annotated, Literal

from fastapi import APIRouter, Depends
from pydantic import BaseModel, ConfigDict, Field

from app import clock
from app.modules.almacen import service as almacen
from app.modules.compras import service as compras
from app.modules.cuentas.service import Account
from app.modules.pedidos import service as pedidos
from app.modules.tablero import schemas as out

from ..comun import Id, done
from ..deps import Db, Writer, allow
from ..schemas import Input, Line

router = APIRouter(prefix="/stock", tags=["almacén"])

Reads = Annotated[Account, Depends(allow("almacen.ver"))]
Keeps = Annotated[Account, Depends(allow("almacen.editar"))]
Quantity = Annotated[Decimal, Field(ge=0, lt=10_000_000, decimal_places=2)]


class NeedOut(BaseModel):
    line: str
    product: str
    quantity: float
    issued: float


class MaterialOut(BaseModel):
    id: int
    code: str
    name: str
    unit: str
    place: str
    min_stock: float
    active: bool
    stock: float
    reserved: float
    incoming: float
    missing: float
    """Lo que habría que pedir para cubrir lo reservado y el mínimo, contando lo que viene en camino."""
    needs: list[NeedOut]


class MaterialIn(Input):
    code: Annotated[Line, Field(min_length=1, max_length=30)]
    name: Annotated[Line, Field(min_length=1, max_length=120)]
    unit: Annotated[Line, Field(min_length=1, max_length=20)]
    place: Annotated[Line, Field(max_length=60)] = ""
    min_stock: Quantity = Decimal(0)
    active: bool = True


class NeedIn(Input):
    line: Annotated[Line, Field(min_length=1, max_length=40)]
    quantity: Quantity
    """Cero quita la reserva."""


class StockMoveIn(Input):
    kind: Literal["entrada", "salida", "conteo"]
    quantity: Quantity
    line: Annotated[Line, Field(max_length=40)] = ""
    note: Annotated[Line, Field(max_length=200)] = ""


class StockMoveOut(BaseModel):
    model_config = ConfigDict(from_attributes=True)
    id: int
    kind: Literal["entrada", "salida", "conteo"]
    quantity: float
    line: str | None
    at: datetime
    who: str
    note: str


class OpenLineOut(BaseModel):
    model_config = ConfigDict(from_attributes=True)
    code: str
    product: str


@router.get("/materials")
def materials(db: Db, user: Reads) -> list[MaterialOut]:
    lines = {l.id: l for l in pedidos.lines(db)}
    coming = compras.incoming(db)
    result = []
    for h in almacen.holdings(db):
        m, arriving = h.material, coming.get(h.material.id, Decimal(0))
        result.append(MaterialOut(
            id=m.id, code=m.code, name=m.name, unit=m.unit, place=m.place, min_stock=float(m.min_stock), active=m.active,
            stock=float(h.stock), reserved=float(h.reserved), incoming=float(arriving),
            missing=float(max(h.reserved + m.min_stock - h.stock - arriving, Decimal(0))) if m.active else 0,
            needs=[NeedOut(line=lines[n.line_id].code, product=lines[n.line_id].product, quantity=float(n.quantity), issued=float(n.issued)) for n in h.needs],
        ))
    return result


@router.get("/lines")
def open_lines(db: Db, user: Reads) -> list[OpenLineOut]:
    """Las O.P.P. a las que todavía puede ir material."""
    return [OpenLineOut.model_validate(l) for l in pedidos.lines(db) if l.status != "entregado"]


@router.post("/materials", status_code=201)
def add_material(data: MaterialIn, db: Writer, user: Keeps) -> out.ChangeOut:
    return done(db, user, almacen.save_material(db, user, None, **data.model_dump()))


@router.put("/materials/{material}")
def edit_material(material: Id, data: MaterialIn, db: Writer, user: Keeps) -> out.ChangeOut:
    return done(db, user, almacen.save_material(db, user, material, **data.model_dump()))


@router.put("/materials/{material}/needs")
def set_need(material: Id, data: NeedIn, db: Writer, user: Keeps) -> out.ChangeOut:
    return done(db, user, almacen.set_need(db, user, material, pedidos.line(db, data.line), data.quantity))


@router.get("/materials/{material}/moves")
def moves(material: Id, db: Db, user: Reads) -> list[StockMoveOut]:
    codes = {l.id: l.code for l in pedidos.lines(db)}
    return [
        StockMoveOut(id=m.id, kind=m.kind, quantity=float(m.quantity), line=codes.get(m.line_id), at=m.at, who=m.who, note=m.note)
        for m in almacen.moves(db, almacen.material(db, material).id)
    ]


@router.post("/materials/{material}/moves", status_code=201)
def add_move(material: Id, data: StockMoveIn, db: Writer, user: Keeps) -> out.ChangeOut:
    line = pedidos.line(db, data.line) if data.line else None
    return done(db, user, almacen.move(db, user, clock.now(), material, kind=data.kind, quantity=data.quantity, line=line, note=data.note))
