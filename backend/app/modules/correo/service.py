import re
from dataclasses import dataclass
from datetime import date, datetime, timedelta
from typing import Literal

from sqlalchemy import delete, select
from sqlalchemy.orm import Session

from app.errors import RuleError, not_found
from app.modules.cuentas.service import Account
from app.modules.nucleo import service as nucleo
from app.modules.nucleo.service import Change
from app.modules.pedidos import service as pedidos

from . import lector, outlook
from .models import InboundMail, MailboxCheck, MailSender, OutboundMail

SHOWN = 100


@dataclass(frozen=True)
class Received:
    mail: InboundMail
    status: str


def receive(db: Session, mail: lector.Mail, now: datetime, interpret: lector.Interpreter | None = None) -> InboundMail | None:
    """Guarda el correo con su borrador. El mismo mensaje dos veces cuenta una."""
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


# ---------- El buzón de Outlook ----------

WINDOW = 7
"""Días hacia atrás que se miran en el buzón, por si el servidor estuvo parado."""
MIN_DAYS, MAX_DAYS = WINDOW, 365
"""Con un plazo menor que `WINDOW`, un correo ya borrado volvería a entrar."""
ADDRESS = re.compile(r"([a-z0-9._%+'-]+)?@([a-z0-9]([a-z0-9-]*[a-z0-9])?\.)+[a-z]{2,}")
PUBLIC = {"@gmail.com", "@googlemail.com", "@hotmail.com", "@hotmail.es", "@outlook.com", "@outlook.es", "@live.com", "@msn.com", "@yahoo.com", "@yahoo.es", "@icloud.com"}


def senders(db: Session) -> list[MailSender]:
    return list(db.scalars(select(MailSender).order_by(MailSender.address)))


def add_sender(db: Session, user: Account, address: str) -> Change:
    address = address.lower()
    if not ADDRESS.fullmatch(address):
        raise RuleError(422, "Escribe una dirección completa, o @ y el dominio de la empresa.")
    if address in PUBLIC:
        raise RuleError(422, f"En {address} puede abrir una cuenta cualquiera. Escribe la dirección completa.")
    if db.scalar(select(MailSender.id).where(MailSender.address == address)):
        raise RuleError(409, f"{address} ya está en la lista.")
    change = nucleo.record(db, user, "correo", f"Se aceptan correos de {address}.")
    db.add(MailSender(address=address))
    return change


def remove_sender(db: Session, user: Account, sender_id: int) -> Change:
    row = db.get(MailSender, sender_id)
    if row is None:
        raise not_found("ese remitente")
    change = nucleo.record(db, user, "correo", f"Ya no se aceptan correos de {row.address}.")
    db.delete(row)
    return change


def keep_days(db: Session) -> int:
    """Días que se guarda un correo recibido. 0 es sin decidir (pregunta 25)."""
    return nucleo.settings(db)["mail_days"]


def set_keep_days(db: Session, user: Account, days: int) -> Change:
    change = nucleo.record(db, user, "correo", f"Los correos recibidos se borran a los {days} días.")
    nucleo.set_value(db, "mail_days", days)
    return change


def purge(db: Session, now: datetime) -> int:
    """Borra los correos recibidos que pasaron su plazo. Los pedidos que salieron de ellos se quedan."""
    days = keep_days(db)
    if not days:
        return 0
    gone = len(db.scalars(delete(InboundMail).where(InboundMail.received_at < now - timedelta(days=days)).returning(InboundMail.id)).all())
    if gone:
        nucleo.record(db, None, "correo", "Se borró 1 correo por su plazo." if gone == 1 else f"Se borraron {gone} correos por su plazo.")
    return gone


def check(db: Session) -> MailboxCheck | None:
    return db.get(MailboxCheck, 1)


def forget_check(db: Session) -> None:
    db.execute(delete(MailboxCheck))


@dataclass(frozen=True)
class Search:
    since: datetime
    senders: set[str]
    known: set[str]


def search(db: Session, now: datetime) -> Search | None:
    """Qué buscar en el buzón. Nada mientras falten los remitentes o el plazo."""
    accepted = {s.address for s in senders(db)}
    if not accepted or not keep_days(db):
        return None
    return Search(now - timedelta(days=WINDOW), accepted, set(db.scalars(select(InboundMail.message_id))))


def checked(db: Session, now: datetime, result: outlook.Arrived | None) -> int:
    """Guarda lo que trajo la consulta y cómo fue; `None` si no se hizo. La lista pudo cambiar mientras se leía: se vuelve a mirar."""
    mails, problem = (result.mails, result.problem) if result else ([], "")
    accepted = {s.address for s in senders(db)}
    new = [m for address, mail in mails if outlook.allowed(address, accepted) and (m := receive(db, mail, now))]
    if new:
        note(db, None, len(new))
    row = check(db)
    if row is None:
        row = MailboxCheck(id=1, checked_at=now, problem=problem)
        db.add(row)
    row.checked_at, row.problem = now, problem
    if result and not problem:
        row.read_at = now
    return len(new)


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
