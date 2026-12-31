"""Pedidos que llegan por correo y textos que el sistema prepara. No envía nada."""

from fastapi import APIRouter

from app import clock, demo
from app.errors import RuleError
from app.modules.correo import ejemplo, lector
from app.modules.correo import service as correo
from app.modules.nucleo import service as nucleo
from app.modules.tablero import informes
from app.modules.tablero import schemas as out

from .. import schemas as body
from ..comun import Id, done
from ..deps import Planner, Reader, Supervisor, Viewer, Writer

router = APIRouter()


@router.get("/mails", tags=["correo"])
def mails(db: Reader, user: Viewer) -> out.MailsOut:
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
def sample_mails(db: Writer, user: Planner) -> out.ChangeOut:
    """Trae correos inventados por el mismo camino que los de verdad. Solo en una base de ejemplo."""
    if not demo.enabled(db):
        raise RuleError(404, "Esta base no es de ejemplo.")
    now = clock.now()
    arrived = [m for raw in ejemplo.mails(now.date()) if (m := correo.receive(db, lector.read(raw), now, lector.simulated))]
    if not arrived:
        raise RuleError(409, "Los correos de ejemplo ya están en la bandeja.")
    return done(db, user, correo.note(db, user, len(arrived)))


@router.post("/mails/prepare", tags=["correo"])
def prepare_mail(data: body.PrepareIn, db: Writer, user: Planner) -> out.ChangeOut:
    """Prepara ya la hoja, el aviso o el resumen, o lo rehace con el programa actual. No envía nada."""
    now = clock.now()
    day = correo.target(db, data.kind, now.date())
    if day is None:
        raise RuleError(409, "No hay un próximo día de trabajo en el calendario.")
    return done(db, user, correo.save(db, user, now, data.kind, day, *informes.write(db, now, data.kind, day)))


@router.get("/mailbox", tags=["correo"])
def mailbox(db: Reader, user: Viewer) -> out.MailboxOut:
    last, days, senders = correo.check(db), correo.keep_days(db), correo.senders(db)
    state = "apagado" if last is None else "incompleto" if not days or not senders else "falla" if last.problem else "conectado"
    return out.MailboxOut(
        state=state, read=last.read_at if last else None, problem=last.problem if last else "", days=days,  # type: ignore[arg-type]
        senders=[out.SenderOut(id=s.id, address=s.address) for s in senders],
    )


@router.post("/mailbox/senders", status_code=201, tags=["correo"])
def add_sender(data: body.SenderIn, db: Writer, user: Supervisor) -> out.ChangeOut:
    return done(db, user, correo.add_sender(db, user, data.address))


@router.delete("/mailbox/senders/{sender}", tags=["correo"])
def remove_sender(sender: Id, db: Writer, user: Supervisor) -> out.ChangeOut:
    return done(db, user, correo.remove_sender(db, user, sender))


@router.put("/mailbox/days", tags=["correo"])
def keep_mails(data: body.KeepIn, db: Writer, user: Supervisor) -> out.ChangeOut:
    return done(db, user, correo.set_keep_days(db, user, data.days))


@router.put("/mails/{mail}", tags=["correo"])
def edit_mail(mail: Id, data: body.MailIn, db: Writer, user: Planner) -> out.ChangeOut:
    return done(db, user, correo.discard(db, user, mail, data.discarded))
