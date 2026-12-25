"""Rutas. Validan la entrada, llaman al servicio y devuelven el programa actualizado."""

from datetime import date
from typing import Annotated

from fastapi import APIRouter, Path, Query, Request, Response
from sqlalchemy.orm import Session

from app import clock, demo
from app.errors import RuleError
from app.modules.almacen import service as almacen
from app.modules.correo import ejemplo, lector
from app.modules.correo import service as correo
from app.modules.cuentas import service as cuentas
from app.modules.nucleo import service as nucleo
from app.modules.pedidos import service as pedidos
from app.modules.planificacion import service as planificacion
from app.modules.tablero import informes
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
    if data.mail is not None:
        correo.link(db, data.mail, data.number)
    return _done(db, planificacion.register_order(
        db, user, clock.now(), number=data.number, quote=data.quote, customer=data.customer, priority=data.priority,
        commercial=data.commercial, planned=data.planned, new_lines=lines, activities=activities,
    ))


# `path`: el número de un pedido y el código de una O.P.P. pueden llevar «/».
@router.put("/orders/{number:path}", tags=["pedidos"])
def edit_order(number: str, data: body.OrderEditIn, db: Writer, user: User) -> out.ChangeOut:
    return _done(db, planificacion.edit_order(
        db, user, clock.now(), number, quote=data.quote, customer=data.customer, priority=data.priority,
        line_edits=[pedidos.LineEdit(l.code, l.product, l.commercial, l.planned) for l in data.lines],
    ))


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


# ---------- Ajustes ----------


@router.get("/holidays", tags=["ajustes"])
def holidays(db: Reader, user: User) -> list[out.HolidayOut]:
    return [
        out.HolidayOut(id=h.id, day=h.day, name=h.name, activities=planificacion.work_on(db, h.day)) for h in nucleo.holidays(db)
    ]


@router.post("/holidays", status_code=201, tags=["ajustes"])
def add_holiday(data: body.HolidayIn, db: Writer, user: Supervisor) -> out.ChangeOut:
    return _done(db, nucleo.add_holiday(db, user, data.day, data.name, clock.now().date()))


@router.delete("/holidays/{holiday}", tags=["ajustes"])
def remove_holiday(holiday: Id, db: Writer, user: Supervisor) -> out.ChangeOut:
    return _done(db, nucleo.remove_holiday(db, user, holiday, clock.now().date()))


@router.get("/catalog", tags=["ajustes"])
def catalog(db: Reader, user: User) -> list[out.TypeOut]:
    return [out.TypeOut(id=t.id, code=t.code, area=t.area, name=t.name, uses=t.uses) for t in planificacion.catalog(db)]


@router.post("/catalog", status_code=201, tags=["ajustes"])
def add_type(data: body.TypeNewIn, db: Writer, user: User) -> out.ChangeOut:
    return _done(db, planificacion.save_type(db, user, type_id=None, area=data.area, name=data.name, code=data.code))


@router.put("/catalog/{kind}", tags=["ajustes"])
def edit_type(kind: Id, data: body.TypeIn, db: Writer, user: User) -> out.ChangeOut:
    return _done(db, planificacion.save_type(db, user, type_id=kind, area=None, name=data.name, code=data.code))


@router.get("/users", tags=["cuentas"])
def users(db: Db, user: Supervisor) -> list[out.AccountOut]:
    return [out.AccountOut(id=u.id, user=u.username, name=u.name, role=u.role, active=u.active) for u in cuentas.users(db)]  # type: ignore[arg-type]


@router.post("/users", status_code=201, tags=["cuentas"])
def add_user(data: body.UserNewIn, db: Writer, user: Supervisor) -> out.ChangeOut:
    cuentas.create_user(db, data.user, data.name, data.role, data.password)
    return _done(db, nucleo.record(db, user, "cuenta", f"Cuenta «{data.user}» creada."))


@router.put("/users/{account}", tags=["cuentas"])
def edit_user(account: Id, data: body.UserEditIn, db: Writer, user: Supervisor) -> out.ChangeOut:
    name = cuentas.edit_user(db, user, account, name=data.name, role=data.role, active=data.active, password=data.password or None)
    state = "guardada" if data.active else "dada de baja"
    return _done(db, nucleo.record(db, user, "cuenta", f"Cuenta «{name}» {state}{', con contraseña nueva' if data.password else ''}."))


@router.put("/session/password", tags=["cuentas"])
def change_password(data: body.PasswordIn, db: Writer, user: User, token: Token) -> out.ChangeOut:
    cuentas.change_password(db, user, token, data.current, data.new)
    return _done(db, nucleo.record(db, user, "cuenta", f"{user.name} cambió su contraseña."))


# ---------- Correo ----------


@router.get("/mails", tags=["correo"])
def mails(db: Reader, user: User) -> out.MailsOut:
    values = nucleo.settings(db)
    return out.MailsOut(
        inbound=[
            out.InboundOut(
                id=r.mail.id, received=r.mail.received_at, sender=r.mail.sender, subject=r.mail.subject, body=r.mail.body,
                problems=r.mail.problems, read_with=r.mail.read_with, status=r.status,  # type: ignore[arg-type]
                order=r.mail.order_number if r.status == "registrado" else None, draft=r.mail.draft,
            )
            for r in correo.inbox(db)
        ],
        outbound=[out.OutboundOut(id=m.id, kind=m.kind, day=m.day, prepared=m.prepared_at, subject=m.subject, body=m.body) for m in correo.outbox(db)],  # type: ignore[arg-type]
        sheet_at=values["sheet_mail_at"], risks_at=values["risk_mail_at"], week_at=values["week_mail_at"],
    )


@router.post("/mails/sample", tags=["correo"])
def sample_mails(db: Writer, user: User) -> out.ChangeOut:
    """Trae correos inventados por el mismo camino que los de verdad. Solo en una base de ejemplo."""
    if not demo.enabled(db):
        raise RuleError(404, "Esta base no es de ejemplo.")
    now = clock.now()
    arrived = [m for raw in ejemplo.mails(now.date()) if (m := correo.receive(db, lector.read(raw), now, lector.simulated))]
    if not arrived:
        raise RuleError(409, "Los correos de ejemplo ya están en la bandeja.")
    return _done(db, correo.note(db, user, len(arrived)))


@router.post("/mails/prepare", tags=["correo"])
def prepare_mail(data: body.PrepareIn, db: Writer, user: User) -> out.ChangeOut:
    """Prepara ya la hoja, el aviso o el resumen, o lo rehace con el programa actual. No envía nada."""
    now = clock.now()
    day = correo.target(db, data.kind, now.date())
    if day is None:
        raise RuleError(409, "No hay un próximo día de trabajo en el calendario.")
    return _done(db, correo.save(db, user, now, data.kind, day, *informes.write(db, now, data.kind, day)))


@router.get("/mailbox", tags=["correo"])
def mailbox(db: Reader, user: User) -> out.MailboxOut:
    last, days, senders = correo.check(db), correo.keep_days(db), correo.senders(db)
    state = "apagado" if last is None else "incompleto" if not days or not senders else "falla" if last.problem else "conectado"
    return out.MailboxOut(
        state=state, read=last.read_at if last else None, problem=last.problem if last else "", days=days,  # type: ignore[arg-type]
        senders=[out.SenderOut(id=s.id, address=s.address) for s in senders],
    )


@router.post("/mailbox/senders", status_code=201, tags=["correo"])
def add_sender(data: body.SenderIn, db: Writer, user: Supervisor) -> out.ChangeOut:
    return _done(db, correo.add_sender(db, user, data.address))


@router.delete("/mailbox/senders/{sender}", tags=["correo"])
def remove_sender(sender: Id, db: Writer, user: Supervisor) -> out.ChangeOut:
    return _done(db, correo.remove_sender(db, user, sender))


@router.put("/mailbox/days", tags=["correo"])
def keep_mails(data: body.KeepIn, db: Writer, user: Supervisor) -> out.ChangeOut:
    return _done(db, correo.set_keep_days(db, user, data.days))


@router.put("/mails/{mail}", tags=["correo"])
def edit_mail(mail: Id, data: body.MailIn, db: Writer, user: User) -> out.ChangeOut:
    return _done(db, correo.discard(db, user, mail, data.discarded))


# ---------- Registro, deshacer y ejemplo ----------


@router.get("/changes", tags=["cambios"])
def changes(
    db: Db, user: User, before: Annotated[int | None, Query(ge=1, lt=2**31)] = None, kind: Annotated[str | None, Query(max_length=40)] = None,
    limit: Annotated[int, Query(ge=1, le=100)] = 50,
) -> out.HistoryOut:
    rows = nucleo.history(db, before=before, kind=kind, limit=limit + 1)
    return out.HistoryOut(
        changes=[out.ChangeRowOut(id=c.id, at=c.at, who=c.who, summary=c.summary, reason=c.reason, kind=c.kind) for c in rows[:limit]],
        more=len(rows) > limit,
    )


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
