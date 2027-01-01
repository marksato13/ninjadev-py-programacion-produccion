"""Calidad: lista de revisión, inspecciones y no conformidades."""

from datetime import datetime
from typing import Annotated, Literal

from fastapi import APIRouter, Depends
from pydantic import BaseModel, Field

from app import clock
from app.modules.calidad import service as calidad
from app.modules.cuentas.service import Account
from app.modules.nucleo import service as nucleo
from app.modules.pedidos import service as pedidos
from app.modules.tablero import schemas as out

from ..comun import Id, done
from ..deps import Db, Writer, allow
from ..schemas import Code, Input, Line

router = APIRouter(prefix="/quality", tags=["calidad"])

Reads = Annotated[Account, Depends(allow("calidad.ver"))]
Checks = Annotated[Account, Depends(allow("calidad.editar"))]
Key = Annotated[int, Field(ge=1, lt=2**31)]
Note = Annotated[Line, Field(max_length=300)]


class CheckItemIn(Input):
    family: Key | None = None
    text: Annotated[Line, Field(min_length=1, max_length=160)]
    active: bool = True


class CheckItemOut(BaseModel):
    id: int
    family: int | None
    family_name: str | None
    text: str
    active: bool


class QualityFamilyOut(BaseModel):
    id: int
    name: str


class ChecklistOut(BaseModel):
    families: list[QualityFamilyOut]
    items: list[CheckItemOut]


class QualityLineOut(BaseModel):
    code: str
    order: str
    product: str
    family: int
    quantity: int
    status: Literal["pendiente", "en_proceso", "culminado", "entregado"]
    approved: int
    open: int
    pending: int


class ResultIn(Input):
    item: Key
    ok: bool


class InspectionIn(Input):
    line: Code
    quantity: Annotated[int, Field(ge=1, lt=1_000_000)]
    passed: Annotated[int, Field(ge=0, lt=1_000_000)]
    results: Annotated[list[ResultIn], Field(max_length=100)] = []
    problem: Note = ""
    note: Note = ""


class ResultOut(BaseModel):
    text: str
    ok: bool


class InspectionOut(BaseModel):
    id: int
    line: str
    product: str
    quantity: int
    passed: int
    at: datetime
    who: str
    note: str
    results: list[ResultOut]
    issue: str | None


class IssueOut(BaseModel):
    id: int
    number: str
    line: str
    product: str
    quantity: int
    problem: str
    found_at: datetime
    found_by: str
    outcome: Literal["reparado", "aceptado", "descartado"] | None
    resolution: str
    closed_at: datetime | None
    closed_by: str


class IssueCloseIn(Input):
    outcome: Literal["reparado", "aceptado", "descartado"]
    resolution: Annotated[Line, Field(min_length=1, max_length=300)]


@router.get("/checklist")
def checklist(db: Db, user: Reads) -> ChecklistOut:
    names = {f.id: f.name for f in nucleo.families(db)}
    return ChecklistOut(
        families=[QualityFamilyOut(id=i, name=n) for i, n in names.items()],
        items=[CheckItemOut(id=c.id, family=c.family_id, family_name=names.get(c.family_id), text=c.text, active=c.active) for c in calidad.checklist(db)],
    )


@router.post("/checklist", status_code=201)
def add_check(data: CheckItemIn, db: Writer, user: Checks) -> out.ChangeOut:
    return done(db, user, calidad.save_check(db, user, None, family_id=data.family, text=data.text, active=data.active))


@router.put("/checklist/{item}")
def edit_check(item: Id, data: CheckItemIn, db: Writer, user: Checks) -> out.ChangeOut:
    return done(db, user, calidad.save_check(db, user, item, family_id=data.family, text=data.text, active=data.active))


@router.get("/lines")
def lines(db: Db, user: Reads) -> list[QualityLineOut]:
    counts = calidad.by_line(db)
    result = []
    for l in pedidos.lines(db):
        q = counts.get(l.id, calidad.Quality())
        result.append(QualityLineOut(
            code=l.code, order=l.order, product=l.product, family=l.family_id, quantity=l.quantity, status=l.status, approved=q.approved, open=q.open, pending=q.pending(l),
        ))
    return result


@router.get("/inspections")
def inspections(db: Db, user: Reads) -> list[InspectionOut]:
    by_id = {l.id: l for l in pedidos.lines(db, cancelled=True)}
    numbers = {n.inspection_id: n.number for n in calidad.issues(db)}
    return [
        InspectionOut(
            id=i.id, line=by_id[i.line_id].code, product=by_id[i.line_id].product, quantity=i.quantity, passed=i.passed, at=i.at, who=i.who, note=i.note,
            results=[ResultOut(text=r.text, ok=r.ok) for r in i.results], issue=numbers.get(i.id),
        )
        for i in calidad.inspections(db)
    ]


@router.post("/inspections", status_code=201)
def inspect(data: InspectionIn, db: Writer, user: Checks) -> out.ChangeOut:
    return done(db, user, calidad.inspect(
        db, user, clock.now(), pedidos.line(db, data.line), quantity=data.quantity, passed=data.passed,
        results={r.item: r.ok for r in data.results}, problem=data.problem, note=data.note,
    ))


@router.get("/issues")
def issues(db: Db, user: Reads) -> list[IssueOut]:
    by_id = {l.id: l for l in pedidos.lines(db, cancelled=True)}
    return [
        IssueOut(
            id=n.id, number=n.number, line=by_id[n.inspection.line_id].code, product=by_id[n.inspection.line_id].product, quantity=n.quantity, problem=n.problem,
            found_at=n.inspection.at, found_by=n.inspection.who, outcome=n.outcome, resolution=n.resolution, closed_at=n.closed_at, closed_by=n.closed_by,
        )
        for n in calidad.issues(db)
    ]


@router.put("/issues/{issue}/outcome")
def close(issue: Id, data: IssueCloseIn, db: Writer, user: Checks) -> out.ChangeOut:
    return done(db, user, calidad.close(db, user, clock.now(), issue, data.outcome, data.resolution))
