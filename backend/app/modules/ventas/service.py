"""Ventas: solicitudes de la web, clientes y cotizaciones."""

from collections.abc import Sequence
from dataclasses import dataclass
from datetime import date, datetime, timedelta
from decimal import ROUND_HALF_UP, Decimal
from ipaddress import ip_address, ip_network

from sqlalchemy import func, select
from sqlalchemy.orm import Session

from app.errors import RuleError, not_found
from app.modules.cuentas.service import Account
from app.modules.nucleo import service as nucleo

from .models import Contact, Customer, Quote, QuoteLine, SalesRequest

AREA = "ventas"
MAX_PER_SENDER = 10
MAX_PER_HOUR = 200
"""Topes de solicitudes en una hora. El primero es por dirección: así quien abusa se frena a sí mismo y no deja
el formulario cerrado para los demás. El segundo es de toda la web, por si llegan de muchas direcciones."""
senders: dict[str, list[datetime]] = {}
"""Solo en memoria: la dirección de quien escribe no se guarda."""


def check_contact(email: str, phone: str) -> None:
    if not email and not phone:
        raise RuleError(422, "Deja un correo o un teléfono para poder responderte.")


def _sender(address: str) -> str:
    """Quien tiene IPv6 dispone de un bloque /64 entero: cuenta como una sola dirección."""
    try:
        ip = ip_address(address)
    except ValueError:
        return address
    return str(ip_network((ip, 64), strict=False)) if ip.version == 6 else address


def receive(db: Session, now: datetime, address: str, *, name: str, company: str, email: str, phone: str, product: str, message: str) -> SalesRequest:
    recent = db.scalar(select(func.count()).select_from(SalesRequest).where(SalesRequest.received_at > now - timedelta(hours=1))) or 0
    for key in [k for k, sent in senders.items() if sent[-1] <= now - timedelta(hours=1)]:
        del senders[key]
    mine = [at for at in senders.get(_sender(address), ()) if at > now - timedelta(hours=1)]
    if recent >= MAX_PER_HOUR or len(mine) >= MAX_PER_SENDER:
        raise RuleError(429, "Hemos recibido muchas solicitudes en poco tiempo. Vuelve a intentarlo en una hora.")
    # Sin el nombre en el resumen ni las filas en el registro: son datos personales y el registro no se borra.
    nucleo.record(db, None, "solicitud", "Solicitud recibida desde la web.", area=AREA)
    request = SalesRequest(received_at=now, name=name, company=company, email=email, phone=phone, product=product, message=message)
    db.add(request)
    db.flush()
    senders[_sender(address)] = [*mine, now]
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

# ---------- Clientes ----------


def customers(db: Session) -> list[Customer]:
    return list(db.scalars(select(Customer).order_by(Customer.active.desc(), func.lower(Customer.name))))


def customer(db: Session, customer_id: int) -> Customer:
    found = db.get(Customer, customer_id)
    if found is None:
        raise not_found("ese cliente")
    return found


def _name_taken(db: Session, name: str, but: int | None = None) -> bool:
    return db.scalar(select(Customer.id).where(func.lower(Customer.name) == name.lower(), Customer.id != (but or 0))) is not None


def save_customer(db: Session, user: Account, customer_id: int | None, *, name: str, address: str, notes: str, active: bool) -> nucleo.Change:
    if _name_taken(db, name, customer_id):
        raise RuleError(409, "Ya hay un cliente con ese nombre.")
    item = customer(db, customer_id) if customer_id else Customer()
    # El nombre no va en el resumen: puede ser una persona y el registro no se borra.
    change = nucleo.record(db, user, "cliente", f"Cliente {customer_id} corregido." if customer_id else "Cliente nuevo.", area=AREA)
    item.name, item.address, item.notes, item.active = name, address, notes, active
    db.add(item)
    return change


def save_contact(db: Session, user: Account, customer_id: int, contact_id: int | None, *, name: str, job: str, email: str, phone: str) -> nucleo.Change:
    if not email and not phone:
        raise RuleError(422, "Escribe un correo o un teléfono del contacto.")
    customer(db, customer_id)
    item = db.get(Contact, contact_id) if contact_id else Contact(customer_id=customer_id)
    if item is None or item.customer_id != customer_id:
        raise not_found("ese contacto")
    change = nucleo.record(db, user, "cliente", f"Contacto del cliente {customer_id} {'corregido' if contact_id else 'añadido'}.", area=AREA)
    item.name, item.job, item.email, item.phone = name, job, email, phone
    db.add(item)
    return change


def delete_contact(db: Session, user: Account, customer_id: int, contact_id: int) -> nucleo.Change:
    item = db.get(Contact, contact_id)
    if item is None or item.customer_id != customer_id:
        raise not_found("ese contacto")
    change = nucleo.record(db, user, "cliente", f"Contacto del cliente {customer_id} eliminado.", area=AREA)
    db.delete(item)
    return change


# ---------- Cotizaciones ----------

CENT = Decimal("0.01")


@dataclass(frozen=True)
class NewQuoteLine:
    product: str
    quantity: int
    unit_price: Decimal


@dataclass(frozen=True)
class Totals:
    subtotal: Decimal
    tax: Decimal
    total: Decimal


def totals(quote: Quote) -> Totals:
    subtotal = sum((line.quantity * line.unit_price for line in quote.lines), Decimal(0)).quantize(CENT)
    tax = (subtotal * quote.tax_pct / 100).quantize(CENT, ROUND_HALF_UP)
    return Totals(subtotal, tax, subtotal + tax)


def quotes(db: Session) -> list[Quote]:
    return list(db.scalars(select(Quote).order_by(Quote.id.desc())))


def accepted(db: Session) -> list[Quote]:
    """Las que esperan que planificación registre su pedido, la más antigua primero."""
    return list(db.scalars(select(Quote).where(Quote.status == "aceptada").order_by(Quote.id)))


def quote(db: Session, quote_id: int) -> Quote:
    found = db.get(Quote, quote_id)
    if found is None:
        raise not_found("esa cotización")
    return found


def _next_number(db: Session) -> str:
    last = db.scalar(select(func.max(Quote.id))) or 0
    return f"COT-{last + 1:04d}"


def save_quote(
    db: Session, user: Account, today: date, quote_id: int | None, *, customer_id: int | None, new_customer: str, request_id: int | None, valid_until: date,
    delivery_days: int | None, notes: str, lines: Sequence[NewQuoteLine],
) -> nucleo.Change:
    """Solo se corrige un borrador: lo enviado es lo que el cliente tiene en la mano.

    Con `new_customer` el cliente se crea a la vez, con el contacto de la solicitud si viene de una.
    """
    item = quote(db, quote_id) if quote_id else None
    if item and item.status != "borrador":
        raise RuleError(409, f"{item.number} ya se envió. Devuélvela a borrador para corregirla.")
    if valid_until < today:
        raise RuleError(422, "La fecha de vigencia ya pasó.")
    if (customer_id is None) == (not new_customer):
        raise RuleError(422, "Elige un cliente o escribe el nombre de uno nuevo.")
    if customer_id is not None and not customer(db, customer_id).active:
        raise RuleError(409, "Ese cliente está inactivo.")
    if new_customer and _name_taken(db, new_customer):
        raise RuleError(409, "Ya hay un cliente con ese nombre. Elígelo en la lista.")
    source = request(db, request_id) if request_id and not item else None
    if source and source.status in ("cotizada", "descartada"):
        raise RuleError(409, "Esa solicitud ya está cerrada.")
    number = item.number if item else _next_number(db)
    change = nucleo.record(db, user, "cotizacion", f"{number} {'corregida' if item else 'creada'}.", area=AREA)
    if customer_id is None:
        contacts = [Contact(name=source.name, email=source.email, phone=source.phone)] if source else []
        owner = Customer(name=new_customer, contacts=contacts)
        db.add(owner)
        db.flush()
        customer_id = owner.id
    if item is None:
        item = Quote(number=number, request_id=request_id, created_on=today, tax_pct=Decimal(str(nucleo.settings(db)["quote_tax_pct"])))
        db.add(item)
    item.customer_id, item.valid_until, item.delivery_days, item.notes = customer_id, valid_until, delivery_days, notes
    item.lines = [QuoteLine(position=i, product=l.product, quantity=l.quantity, unit_price=l.unit_price) for i, l in enumerate(lines)]
    if source:
        source.status = "cotizada"
    return change


MOVES = {"borrador": {"enviada"}, "enviada": {"borrador", "aceptada", "rechazada"}, "aceptada": {"enviada"}, "rechazada": {"enviada"}, "pedido": set()}
"""Hacia dónde puede ir cada estado. A «pedido» solo se llega registrándolo en planificación."""


def set_quote_status(db: Session, user: Account, today: date, quote_id: int, status: str, reason: str) -> nucleo.Change:
    item = quote(db, quote_id)
    if status not in MOVES[item.status]:
        raise RuleError(409, f"{item.number} ya tiene pedido." if item.status == "pedido" else f"{item.number} está {item.status}: no puede pasar a {status}.")
    if status == "aceptada" and item.valid_until < today:
        raise RuleError(409, f"{item.number} venció. Devuélvela a borrador y dale otra vigencia.")
    if status == "rechazada" and not reason:
        raise RuleError(422, "Escribe por qué no se aceptó.")
    words = {"borrador": "vuelve a borrador", "enviada": "enviada" if item.status == "borrador" else "vuelve a estar enviada"}.get(status, status)
    change = nucleo.record(db, user, "cotizacion", f"{item.number}: {words}.", reason, area=AREA)
    item.status, item.reason = status, reason if status == "rechazada" else ""
    return change


def link_order(db: Session, number: str, order_id: int) -> None:
    """Enlaza el pedido recién registrado con su cotización. Una cotización que no es de aquí se queda como texto (RN-06)."""
    item = db.scalar(select(Quote).where(Quote.number == number))
    if item is None:
        return
    if item.status != "aceptada":
        raise RuleError(409, f"{number} ya tiene pedido." if item.status == "pedido" else f"{number} todavía no está aceptada.")
    item.status, item.order_id = "pedido", order_id
