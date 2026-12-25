"""Rutas. Validan la entrada, llaman al servicio y devuelven el programa actualizado."""

from datetime import date
from typing import Annotated

from fastapi import APIRouter, Path, Request, Response
from sqlalchemy.orm import Session

from app import clock, demo
from app.errors import RuleError
from app.modules.almacen import service as almacen
from app.modules.cuentas import service as cuentas
from app.modules.nucleo import service as nucleo
from app.modules.pedidos import service as pedidos
from app.modules.planificacion import service as planificacion
from app.modules.tablero import schemas as out
from app.modules.tablero import service as tablero
from app.motor.plan import Moment

from . import schemas as body
from .deps import Db, Reader, Supervisor, Token, User, Writer

router = APIRouter()
Id = Annotated[int, Path(ge=1, lt=2**31)]


def _done(db: Session, change: nucleo.Change) -> out.ChangeOut:
    db.flush()
    db.expire_all()
    return out.ChangeOut(change=change.id, plan=tablero.plan(db, clock.now()))


def _user(account: cuentas.Account) -> body.UserOut:
    return body.UserOut(user=account.username, name=account.name, role=account.role)


# ---------- Sesión ----------


@router.post("/session", tags=["sesión"])
def sign_in(data: body.SignIn, request: Request, db: Db) -> body.SessionOut:
    """La dirección la pone el último proxy, que es el nuestro."""
    forwarded = request.headers.get("x-forwarded-for", "").split(",")[-1].strip()
    address = forwarded or (request.client.host if request.client else "")
    token, account = cuentas.sign_in(db, data.user, data.password, address)
    return body.SessionOut(token=token, seconds=cuentas.SESSION_HOURS * 3600, user=_user(account))


@router.get("/session", tags=["sesión"])
def who(user: User) -> body.UserOut:
    return _user(user)


@router.delete("/session", status_code=204, tags=["sesión"])
def sign_out(db: Db, token: Token) -> Response:
    cuentas.sign_out(db, token)
    return Response(status_code=204)


# ---------- Programa ----------


@router.get("/plan", tags=["programa"])
def plan(db: Reader, user: User) -> out.PlanOut:
    return tablero.plan(db, clock.now())


@router.get("/plan/version", tags=["programa"])
def plan_version(db: Db, user: User) -> out.VersionOut:
    """Barata: las pantallas la consultan para enterarse de lo que guardan las demás (RNF-04)."""
    return out.VersionOut(version=nucleo.version(db), now=tablero.moment(nucleo.moment(clock.now())))


def _lines(db: Session, data: body.BreakdownIn) -> tuple[list[pedidos.NewLine], list[planificacion.NewActivity]]:
    families = {f.code: f.id for f in nucleo.families(db)}
    if unknown := next((l.family for l in data.lines if l.family not in families), None):
        raise RuleError(422, f"No existe la familia «{unknown}».")
    lines = [pedidos.NewLine(l.code, l.product, l.quantity, families[l.family]) for l in data.lines]
    activities = [
        planificacion.NewActivity(a.row, a.line, a.quantity, a.area, a.name, a.minutes, a.kind == "por_lote") for a in data.activities
    ]
    return lines, activities


@router.post("/orders/preview", tags=["pedidos"])
def preview_order(data: body.BreakdownIn, db: Reader, user: User) -> out.FitOut:
    """Dónde cabría el pedido. No guarda nada."""
    lines, activities = _lines(db, data)
    known = {l.code for l in lines}
    areas = {a.code for a in nucleo.areas(db)}
    activities = [a for a in activities if a.line in known and a.area in areas]
    program, placed, unplaced = planificacion.fit(db, clock.now(), lines, activities)
    slots = planificacion.motor.timetable([*program.plan.blocks, *placed], program.plan.people)
    details = {f"a{i}": planificacion.Detail(a.name, "", None) for i, a in enumerate(activities)}
    return out.FitOut(blocks=tablero.blocks(placed, slots, details), unplaced=unplaced)


@router.post("/orders", status_code=201, tags=["pedidos"])
def create_order(data: body.OrderIn, db: Writer, user: User) -> out.ChangeOut:
    lines, activities = _lines(db, data)
    return _done(db, planificacion.register_order(
        db, user, clock.now(), number=data.number, quote=data.quote, customer=data.customer, priority=data.priority,
        commercial=data.commercial, planned=data.planned, new_lines=lines, activities=activities,
    ))


# `path`: el código de una O.P.P. puede llevar «/».
@router.post("/lines/{code:path}/deliveries", status_code=201, tags=["almacén"])
def deliver(code: str, data: body.DeliveryIn, db: Writer, user: User) -> out.ChangeOut:
    line = pedidos.line(db, code)
    change = almacen.register(db, user, line, data.quantity, clock.now().date(), seen=data.delivered)
    planificacion.refresh_status(db, line.id)
    return _done(db, change)


@router.post("/reschedule/preview", tags=["reprogramar"])
def preview_reschedule(data: body.RescheduleIn, db: Reader, user: User) -> out.SimulationsOut:
    """Las tres salidas a la vez, para compararlas. No guarda nada."""
    program, sims = planificacion.simulate(
        db, clock.now(), data.line, Moment(data.day, data.clock), data.overtime_per_person, ["primero", "extra", "fecha"],
    )
    return out.SimulationsOut(
        version=nucleo.version(db), **{mode: tablero.simulation(program, sim) for mode, sim in sims.items()},
    )


@router.post("/reschedule", status_code=201, tags=["reprogramar"])
def confirm_reschedule(data: body.ConfirmIn, db: Writer, user: User) -> out.ChangeOut:
    return _done(db, planificacion.apply_reschedule(
        db, user, clock.now(), line=data.line, start=Moment(data.day, data.clock), overtime=data.overtime_per_person,
        mode=data.mode, reason=data.reason, seen=data.version,
    ))


# ---------- Personas y capacidad ----------


@router.put("/blocks/{block}/people", tags=["personas"])
def set_people(block: Id, data: body.PeopleIn, db: Writer, user: User) -> out.ChangeOut:
    return _done(db, planificacion.set_people(db, user, clock.now(), block, data.people))


@router.put("/areas/{area}/days/{day}/present", tags=["personas"])
def set_present(area: str, day: date, data: body.PeopleIn, db: Writer, user: User) -> out.ChangeOut:
    return _done(db, planificacion.set_present(db, user, clock.now(), area, day, data.people))


@router.put("/areas/{area}/days/{day}/overtime", tags=["personas"])
def set_overtime(area: str, day: date, data: body.MinutesIn, db: Writer, user: User) -> out.ChangeOut:
    return _done(db, planificacion.set_overtime(db, user, clock.now(), area, day, data.minutes))


@router.post("/areas/{area}/staff", status_code=201, tags=["personas"])
def set_staff(area: str, data: body.StaffIn, db: Writer, user: Supervisor) -> out.ChangeOut:
    return _done(db, nucleo.set_staffing(db, user, area, data.people, data.valid_from, clock.now().date()))


# ---------- Avance y esperas ----------


@router.put("/blocks/{block}/progress", tags=["avance"])
def set_progress(block: Id, data: body.ProgressIn, db: Writer, user: User) -> out.ChangeOut:
    return _done(db, planificacion.record_progress(
        db, user, clock.now(), block, pct=data.pct, minutes=data.minutes, reason_id=data.reason, keep_wait="reason" not in data.model_fields_set,
    ))


@router.post("/waits", status_code=201, tags=["avance"])
def open_wait(data: body.WaitIn, db: Writer, user: User) -> out.ChangeOut:
    return _done(db, planificacion.open_wait(db, user, clock.now(), data.block, data.reason, data.detail, data.expected))


@router.post("/waits/{wait}/close", tags=["avance"])
def close_wait(wait: Id, db: Writer, user: User) -> out.ChangeOut:
    return _done(db, planificacion.close_wait(db, user, clock.now(), wait))


# ---------- Deshacer y ejemplo ----------


@router.post("/changes/{change}/undo", tags=["cambios"])
def undo(change: Id, db: Writer, user: User) -> out.ChangeOut:
    result = nucleo.undo(db, user, change)
    nucleo.check_rules(db)
    return _done(db, result)


@router.post("/demo/reset", tags=["ejemplo"])
def reset(db: Writer, user: Supervisor) -> out.ChangeOut:
    """Vuelve a los datos inventados y borra lo demás. Solo existe en una base que nació de ellos."""
    if not demo.enabled(db):
        raise RuleError(404, "Esta base no es de ejemplo.")
    return _done(db, demo.seed(db, clock.now(), discard=True))
