"""Feriados, catálogo, registro de cambios, deshacer y datos de ejemplo."""

from typing import Annotated

from fastapi import APIRouter, Query

from app import clock, demo
from app.errors import RuleError
from app.modules.nucleo import service as nucleo
from app.modules.planificacion import service as planificacion
from app.modules.tablero import schemas as out

from .. import schemas as body
from ..comun import Id, done, visible_areas
from ..deps import Db, Planner, Reader, Supervisor, User, Viewer, Writer
from .produccion import Receiver

router = APIRouter()


@router.get("/holidays", tags=["ajustes"])
def holidays(db: Reader, user: Viewer) -> list[out.HolidayOut]:
    return [
        out.HolidayOut(id=h.id, day=h.day, name=h.name, activities=planificacion.work_on(db, h.day)) for h in nucleo.holidays(db)
    ]


@router.post("/holidays", status_code=201, tags=["ajustes"])
def add_holiday(data: body.HolidayIn, db: Writer, user: Supervisor) -> out.ChangeOut:
    return done(db, user, nucleo.add_holiday(db, user, data.day, data.name, clock.now().date()))


@router.delete("/holidays/{holiday}", tags=["ajustes"])
def remove_holiday(holiday: Id, db: Writer, user: Supervisor) -> out.ChangeOut:
    return done(db, user, nucleo.remove_holiday(db, user, holiday, clock.now().date()))


@router.get("/catalog", tags=["ajustes"])
def catalog(db: Reader, user: Viewer) -> list[out.TypeOut]:
    return [out.TypeOut(id=t.id, code=t.code, area=t.area, name=t.name, uses=t.uses) for t in planificacion.catalog(db)]


@router.post("/catalog", status_code=201, tags=["ajustes"])
def add_type(data: body.TypeNewIn, db: Writer, user: Planner) -> out.ChangeOut:
    return done(db, user, planificacion.save_type(db, user, type_id=None, area=data.area, name=data.name, code=data.code))


@router.put("/catalog/{kind}", tags=["ajustes"])
def edit_type(kind: Id, data: body.TypeIn, db: Writer, user: Planner) -> out.ChangeOut:
    return done(db, user, planificacion.save_type(db, user, type_id=kind, area=None, name=data.name, code=data.code))


# ---------- Registro, deshacer y ejemplo ----------


@router.get("/changes", tags=["cambios"])
def changes(
    db: Db, user: User, before: Annotated[int | None, Query(ge=1, lt=2**31)] = None, kind: Annotated[str | None, Query(max_length=40)] = None,
    limit: Annotated[int, Query(ge=1, le=100)] = 50,
) -> out.HistoryOut:
    rows = nucleo.history(db, areas=visible_areas(user), before=before, kind=kind, limit=limit + 1)
    return out.HistoryOut(
        changes=[out.ChangeRowOut(id=c.id, at=c.at, who=c.who, summary=c.summary, reason=c.reason, area=c.area, kind=c.kind) for c in rows[:limit]],
        more=len(rows) > limit,
    )


@router.post("/changes/{change}/undo", tags=["cambios"])
def undo(change: Id, db: Writer, user: Receiver) -> out.ChangeOut:
    result = nucleo.undo(db, user, change)
    nucleo.check_rules(db)
    return done(db, user, result)


@router.post("/demo/reset", tags=["ejemplo"])
def reset(db: Writer, user: Supervisor) -> out.ChangeOut:
    """Vuelve a los datos inventados y borra lo demás. Solo existe en una base que nació de ellos."""
    if not demo.enabled(db):
        raise RuleError(404, "Esta base no es de ejemplo.")
    return done(db, user, demo.seed(db, clock.now(), discard=True))
