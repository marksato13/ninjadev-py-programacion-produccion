"""Mantenimiento: máquinas y órdenes de trabajo."""

from datetime import date, datetime
from typing import Annotated, Literal

from fastapi import APIRouter, Depends
from pydantic import BaseModel, Field

from app import clock
from app.errors import RuleError
from app.modules.cuentas.service import Account
from app.modules.mantenimiento import service as mantenimiento
from app.modules.nucleo import service as nucleo
from app.modules.tablero import schemas as out

from ..comun import Id, done
from ..deps import Db, Writer, allow
from ..schemas import Code, Input, Line

router = APIRouter(prefix="/maintenance", tags=["mantenimiento"])

Reads = Annotated[Account, Depends(allow("mantenimiento.ver"))]
Fixes = Annotated[Account, Depends(allow("mantenimiento.editar"))]
Reports = Annotated[Account, Depends(allow("mantenimiento.editar", "produccion.editar"))]
"""Quien dirige la producción avisa de una falla sin esperar a Mantenimiento."""
Key = Annotated[int, Field(ge=1, lt=2**31)]


class MachineIn(Input):
    code: Code
    name: Annotated[Line, Field(min_length=1, max_length=120)]
    area: Annotated[Line, Field(max_length=40)] | None = None
    every_days: Annotated[int, Field(ge=1, le=3650)] | None = None
    active: bool = True


class MachineOut(BaseModel):
    id: int
    code: str
    name: str
    area: str | None
    area_name: str | None
    every_days: int | None
    due_on: date | None
    overdue: bool
    stopped: bool
    planned: str | None
    active: bool


class PlantAreaOut(BaseModel):
    code: str
    name: str


class MachinesOut(BaseModel):
    areas: list[PlantAreaOut]
    machines: list[MachineOut]


class MaintenanceIn(Input):
    machine: Key
    kind: Literal["preventivo", "correctivo"]
    problem: Annotated[Line, Field(min_length=1, max_length=500)]
    stops: bool
    planned_on: date


class MaintenanceOut(BaseModel):
    id: int
    number: str
    machine: str
    machine_name: str
    kind: Literal["preventivo", "correctivo"]
    problem: str
    stops: bool
    planned_on: date
    late: bool
    status: Literal["pendiente", "en_curso", "cerrada", "anulada"]
    solution: str
    opened_at: datetime
    opened_by: str
    closed_at: datetime | None
    closed_by: str


class MaintenanceStatusIn(Input):
    status: Literal["en_curso", "cerrada", "anulada"]
    solution: Annotated[Line, Field(max_length=500)] = ""


@router.get("/machines")
def machines(db: Db, user: Reads) -> MachinesOut:
    areas = {a.id: PlantAreaOut(code=a.code, name=a.name) for a in nucleo.areas(db)}
    today = clock.now().date()
    items = [
        MachineOut(
            id=s.machine.id, code=s.machine.code, name=s.machine.name, area=areas[s.machine.area_id].code if s.machine.area_id else None,
            area_name=areas[s.machine.area_id].name if s.machine.area_id else None, every_days=s.machine.every_days,
            due_on=s.due_on, overdue=s.overdue(today), stopped=s.stopped, planned=s.planned, active=s.machine.active,
        )
        for s in mantenimiento.machines(db)
    ]
    return MachinesOut(areas=list(areas.values()), machines=items)


@router.post("/machines", status_code=201)
def add_machine(data: MachineIn, db: Writer, user: Fixes) -> out.ChangeOut:
    return done(db, user, mantenimiento.save_machine(db, user, clock.now().date(), None, **data.model_dump()))


@router.put("/machines/{machine}")
def edit_machine(machine: Id, data: MachineIn, db: Writer, user: Fixes) -> out.ChangeOut:
    return done(db, user, mantenimiento.save_machine(db, user, clock.now().date(), machine, **data.model_dump()))


@router.get("/orders")
def orders(db: Db, user: Reads) -> list[MaintenanceOut]:
    today = clock.now().date()
    return [
        MaintenanceOut(
            id=o.id, number=o.number, machine=o.machine.code, machine_name=o.machine.name, kind=o.kind, problem=o.problem, stops=o.stops, planned_on=o.planned_on,
            late=o.status in mantenimiento.OPEN and o.planned_on < today, status=o.status, solution=o.solution, opened_at=o.opened_at, opened_by=o.opened_by,
            closed_at=o.closed_at, closed_by=o.closed_by,
        )
        for o in mantenimiento.orders(db)
    ]


@router.post("/orders", status_code=201)
def open_order(data: MaintenanceIn, db: Writer, user: Reports) -> out.ChangeOut:
    if data.kind == "preventivo" and "mantenimiento.editar" not in user.permissions:
        raise RuleError(403, "Solo Mantenimiento programa un preventivo.")
    return done(db, user, mantenimiento.open_order(
        db, user, clock.now(), machine_id=data.machine, kind=data.kind, problem=data.problem, stops=data.stops, planned_on=data.planned_on,
    ))


@router.put("/orders/{order}/status")
def advance(order: Id, data: MaintenanceStatusIn, db: Writer, user: Fixes) -> out.ChangeOut:
    return done(db, user, mantenimiento.advance(db, user, clock.now(), order, data.status, data.solution))
