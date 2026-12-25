from dataclasses import dataclass
from datetime import date, datetime

from sqlalchemy import select
from sqlalchemy.orm import Session

from app.errors import RuleError, not_found
from app.modules.cuentas.service import Account
from app.modules.nucleo import service as nucleo
from app.modules.nucleo.service import Change
from app.modules.pedidos import service as pedidos

from . import lector
from .models import InboundMail, OutboundMail

SHOWN = 100


@dataclass(frozen=True)
class Received:
    mail: InboundMail
    status: str


def receive(db: Session, raw: bytes, now: datetime, interpret: lector.Interpreter | None = None) -> InboundMail | None:
    """Guarda el correo con su borrador. El mismo mensaje dos veces cuenta una."""
    mail = lector.read(raw)
    if db.scalar(select(InboundMail.id).where(InboundMail.message_id == mail.message_id)):
        return None
    draft, how = lector.propose(mail, interpret)
    row = InboundMail(
        message_id=mail.message_id, received_at=now, sender=mail.sender, subject=mail.subject, body=mail.body, problems=mail.problems,
        read_with=how, draft=draft.model_dump(mode="json") if draft else None,
    )
    db.add(row)
    db.flush()
    return row


def note(db: Session, user: Account | None, count: int) -> Change:
    return nucleo.record(db, user, "correo", "Llegó 1 correo." if count == 1 else f"Llegaron {count} correos.")


def _status(mail: InboundMail, numbers: set[str]) -> str:
    if mail.order_number in numbers:
        return "registrado"
    return "descartado" if mail.discarded else "pendiente"


def inbox(db: Session) -> list[Received]:
    numbers = {o.number for o in pedidos.orders(db)}
    rows = db.scalars(select(InboundMail).order_by(InboundMail.received_at.desc(), InboundMail.id.desc()).limit(SHOWN))
    return [Received(m, _status(m, numbers)) for m in rows]


def _pending(db: Session, mail_id: int) -> InboundMail:
    mail = db.get(InboundMail, mail_id)
    if mail is None:
        raise not_found("ese correo")
    if _status(mail, {o.number for o in pedidos.orders(db)}) == "registrado":
        raise RuleError(409, f"De ese correo ya salió el pedido {mail.order_number}.")
    return mail


def discard(db: Session, user: Account, mail_id: int, discarded: bool) -> Change:
    mail = _pending(db, mail_id)
    mail.discarded = discarded
    return nucleo.record(db, user, "correo", f"Correo {mail_id} {'descartado' if discarded else 'recuperado'}.")


def link(db: Session, mail_id: int, number: str) -> None:
    """Anota qué pedido salió del correo. Se llama antes de registrarlo, en la misma transacción."""
    mail = _pending(db, mail_id)
    mail.order_number, mail.discarded = number, False


# ---------- Hoja del día ----------


def sheets(db: Session) -> list[OutboundMail]:
    return list(db.scalars(select(OutboundMail).order_by(OutboundMail.day.desc()).limit(SHOWN)))


def sheet_due(db: Session, now: datetime, day: date) -> bool:
    """Toca preparar la hoja: ya pasó la hora, hoy se trabaja y todavía no está."""
    at = nucleo.moment(now)
    if at.clock < nucleo.settings(db)["sheet_mail_at"] or not nucleo.calendar(db, at.day, at.day)[0].minutes:
        return False
    return db.scalar(select(OutboundMail.id).where(OutboundMail.day == day)) is None


def save_sheet(db: Session, user: Account | None, now: datetime, day: date, subject: str, body: str) -> Change:
    change = nucleo.record(db, user, "correo", f"Hoja del {day:%d/%m/%Y} preparada para enviar.")
    row = db.scalar(select(OutboundMail).where(OutboundMail.day == day))
    if row is None:
        db.add(OutboundMail(day=day, prepared_at=now, subject=subject, body=body))
    else:
        row.prepared_at, row.subject, row.body = now, subject, body
    return change
