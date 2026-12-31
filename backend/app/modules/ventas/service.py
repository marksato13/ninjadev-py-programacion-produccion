"""Ventas: lo que llega de la web y lo que se hace con ello."""

from datetime import datetime, timedelta

from sqlalchemy import func, select
from sqlalchemy.orm import Session

from app.errors import RuleError, not_found
from app.modules.cuentas.service import Account
from app.modules.nucleo import service as nucleo

from .models import SalesRequest

AREA = "ventas"
MAX_PER_HOUR = 30
"""Tope de solicitudes de toda la web en una hora: frena a un programa, no a un día con mucha gente."""


def check_contact(email: str, phone: str) -> None:
    if not email and not phone:
        raise RuleError(422, "Deja un correo o un teléfono para poder responderte.")


def receive(db: Session, now: datetime, *, name: str, company: str, email: str, phone: str, product: str, message: str) -> SalesRequest:
    recent = db.scalar(select(func.count()).select_from(SalesRequest).where(SalesRequest.received_at > now - timedelta(hours=1))) or 0
    if recent >= MAX_PER_HOUR:
        raise RuleError(429, "Hemos recibido muchas solicitudes en poco tiempo. Vuelve a intentarlo en una hora.")
    # Sin el nombre en el resumen ni las filas en el registro: son datos personales y el registro no se borra.
    nucleo.record(db, None, "solicitud", "Solicitud recibida desde la web.", area=AREA)
    request = SalesRequest(received_at=now, name=name, company=company, email=email, phone=phone, product=product, message=message)
    db.add(request)
    db.flush()
    return request


def requests(db: Session) -> list[SalesRequest]:
    """Las que faltan atender primero; dentro de cada grupo, la más reciente arriba."""
    return list(db.scalars(select(SalesRequest).order_by(SalesRequest.status.in_(("cotizada", "descartada")), SalesRequest.received_at.desc(), SalesRequest.id.desc())))


def request(db: Session, request_id: int) -> SalesRequest:
    found = db.get(SalesRequest, request_id)
    if found is None:
        raise not_found("esa solicitud")
    return found


def set_status(db: Session, user: Account, request_id: int, status: str, reason: str) -> nucleo.Change:
    item = request(db, request_id)
    if item.status == "cotizada":
        raise RuleError(409, "Esta solicitud ya tiene cotización.")
    if status == "descartada" and not reason:
        raise RuleError(422, "Escribe por qué se descarta.")
    words = {"nueva": "vuelve a estar por atender", "en_curso": "en atención", "descartada": "descartada"}[status]
    change = nucleo.record(db, user, "solicitud", f"Solicitud {item.id}: {words}.", reason, area=AREA)
    item.status, item.reason = status, reason if status == "descartada" else ""
    return change
