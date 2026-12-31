from datetime import date, datetime
from decimal import Decimal

from sqlalchemy import CheckConstraint, DateTime, ForeignKey, Numeric
from sqlalchemy.orm import Mapped, mapped_column, relationship

from app.db import Base

REQUEST_STATUS = ("nueva", "en_curso", "cotizada", "descartada")


class SalesRequest(Base):
    """Lo que alguien pide desde la web, tal como lo escribió. No pasa por el registro de filas: son datos personales."""

    __tablename__ = "sales_requests"
    __table_args__ = (
        CheckConstraint(f"status IN {REQUEST_STATUS}", name="status"),
        CheckConstraint("email <> '' OR phone <> ''", name="contact"),
        CheckConstraint("status <> 'descartada' OR reason <> ''", name="reason"),
    )
    id: Mapped[int] = mapped_column(primary_key=True)
    received_at: Mapped[datetime] = mapped_column(DateTime(timezone=True), index=True)
    name: Mapped[str]
    company: Mapped[str]
    email: Mapped[str]
    phone: Mapped[str]
    product: Mapped[str]
    """Nombre del producto o servicio desde el que escribió. Vacío si fue una consulta general."""
    message: Mapped[str]
    status: Mapped[str] = mapped_column(server_default="nueva")
    reason: Mapped[str] = mapped_column(server_default="")
    """Por qué se descartó."""

QUOTE_STATUS = ("borrador", "enviada", "aceptada", "rechazada", "pedido")


class Customer(Base):
    """Tampoco pasa por el registro de filas: un cliente puede ser una persona."""

    __tablename__ = "customers"
    __table_args__ = (CheckConstraint("btrim(name) <> ''", name="name"),)
    id: Mapped[int] = mapped_column(primary_key=True)
    name: Mapped[str] = mapped_column(unique=True)
    address: Mapped[str] = mapped_column(server_default="")
    notes: Mapped[str] = mapped_column(server_default="")
    active: Mapped[bool] = mapped_column(server_default="true")
    contacts: Mapped[list["Contact"]] = relationship(order_by="Contact.id", lazy="selectin")


class Contact(Base):
    __tablename__ = "contacts"
    __table_args__ = (CheckConstraint("email <> '' OR phone <> ''", name="contact"),)
    id: Mapped[int] = mapped_column(primary_key=True)
    customer_id: Mapped[int] = mapped_column(ForeignKey("customers.id"), index=True)
    name: Mapped[str]
    job: Mapped[str] = mapped_column(server_default="")
    email: Mapped[str] = mapped_column(server_default="")
    phone: Mapped[str] = mapped_column(server_default="")


class Quote(Base):
    """Cotización. Al registrarse el pedido queda enlazada con él y ya no cambia."""

    __tablename__ = "quotes"
    __table_args__ = (
        CheckConstraint(f"status IN {QUOTE_STATUS}", name="status"),
        CheckConstraint("status <> 'rechazada' OR reason <> ''", name="reason"),
        CheckConstraint("(status = 'pedido') = (order_id IS NOT NULL)", name="order"),
        CheckConstraint("valid_until >= created_on", name="valid"),
        CheckConstraint("tax_pct BETWEEN 0 AND 100", name="tax"),
    )
    id: Mapped[int] = mapped_column(primary_key=True)
    number: Mapped[str] = mapped_column(unique=True)
    customer_id: Mapped[int] = mapped_column(ForeignKey("customers.id"), index=True)
    request_id: Mapped[int | None] = mapped_column(ForeignKey("sales_requests.id"), unique=True)
    order_id: Mapped[int | None] = mapped_column(ForeignKey("customer_orders.id"), unique=True)
    created_on: Mapped[date]
    valid_until: Mapped[date]
    delivery_days: Mapped[int | None]
    """Días laborables que se ofrecen."""
    tax_pct: Mapped[Decimal] = mapped_column(Numeric(5, 2))
    """El impuesto de ese día: si cambia, las cotizaciones hechas no se mueven."""
    status: Mapped[str] = mapped_column(server_default="borrador")
    reason: Mapped[str] = mapped_column(server_default="")
    notes: Mapped[str] = mapped_column(server_default="")
    customer: Mapped[Customer] = relationship(lazy="joined")
    lines: Mapped[list["QuoteLine"]] = relationship(order_by="QuoteLine.position", lazy="selectin", cascade="all, delete-orphan")


class QuoteLine(Base):
    __tablename__ = "quote_lines"
    __table_args__ = (
        CheckConstraint("btrim(product) <> ''", name="product"),
        CheckConstraint("quantity > 0", name="quantity"),
        CheckConstraint("unit_price >= 0", name="price"),
    )
    id: Mapped[int] = mapped_column(primary_key=True)
    quote_id: Mapped[int] = mapped_column(ForeignKey("quotes.id"), index=True)
    position: Mapped[int]
    product: Mapped[str]
    quantity: Mapped[int]
    unit_price: Mapped[Decimal] = mapped_column(Numeric(12, 2))
