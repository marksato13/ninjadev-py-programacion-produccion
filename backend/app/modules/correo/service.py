from dataclasses import dataclass
from datetime import date, datetime
from typing import Literal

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


# ---------- Lo que se prepara solo ----------

Kind = Literal["hoja", "riesgos", "semana"]
TIMES: dict[Kind, str] = {"hoja": "sheet_mail_at", "riesgos": "risk_mail_at", "semana": "week_mail_at"}
"""Ajuste con la hora de cada uno. Provisional: pregunta 25."""
KEPT = 10
"""Cuántos de cada clase se enseñan."""


def outbox(db: Session) -> list[OutboundMail]:
    return [
        m for kind in TIMES
        for m in db.scalars(select(OutboundMail).where(OutboundMail.kind == kind).order_by(OutboundMail.day.desc()).limit(KEPT))
    ]


def target(db: Session, kind: Kind, today: date) -> date | None:
    """De qué día es lo que se prepararía hoy."""
    if kind == "hoja":
        return nucleo.next_work_day(db, today)
    return today if kind == "riesgos" else nucleo.monday(today)


def due(db: Session, now: datetime, kind: Kind) -> date | None:
    """El día que toca preparar: ya pasó su hora, hoy se trabaja y todavía no está. El resumen, el último día de trabajo de la semana."""
    at = nucleo.moment(now)
    if at.clock < nucleo.settings(db)[TIMES[kind]] or not nucleo.calendar(db, at.day, at.day)[0].minutes:
        return None
    if kind == "semana" and (following := nucleo.next_work_day(db, at.day)) and nucleo.monday(following) == nucleo.monday(at.day):
        return None
    day = target(db, kind, at.day)
    if day is None or db.scalar(select(OutboundMail.id).where(OutboundMail.kind == kind, OutboundMail.day == day)):
        return None
    return day


def save(db: Session, user: Account | None, now: datetime, kind: Kind, day: date, subject: str, body: str) -> Change:
    change = nucleo.record(db, user, "correo", f"Preparado sin enviar: {subject}.")
    row = db.scalar(select(OutboundMail).where(OutboundMail.kind == kind, OutboundMail.day == day))
    if row is None:
        db.add(OutboundMail(kind=kind, day=day, prepared_at=now, subject=subject, body=body))
    else:
        row.prepared_at, row.subject, row.body = now, subject, body
    return change
