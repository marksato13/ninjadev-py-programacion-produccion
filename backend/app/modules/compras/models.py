from datetime import date, datetime
from decimal import Decimal

from sqlalchemy import CheckConstraint, DateTime, ForeignKey, Numeric, UniqueConstraint
from sqlalchemy.orm import Mapped, mapped_column, relationship

from app.db import Base

Amount = Numeric(12, 2)


class Supplier(Base):
    """Fuera del registro de filas: lleva el nombre y el teléfono de una persona."""

    __tablename__ = "suppliers"
    __table_args__ = (CheckConstraint("btrim(name) <> ''", name="name"),)
    id: Mapped[int] = mapped_column(primary_key=True)
    name: Mapped[str] = mapped_column(unique=True)
    supplies: Mapped[str] = mapped_column(server_default="")
    """Qué vende."""
    contact: Mapped[str] = mapped_column(server_default="")
    email: Mapped[str] = mapped_column(server_default="")
    phone: Mapped[str] = mapped_column(server_default="")
    active: Mapped[bool] = mapped_column(server_default="true")


class PurchaseOrder(Base):
    __tablename__ = "purchase_orders"
    __table_args__ = (
        CheckConstraint("status IN ('emitida', 'recibida', 'anulada')", name="status"),
        CheckConstraint("status <> 'anulada' OR reason <> ''", name="reason"),
        CheckConstraint("expected_on >= created_on", name="expected"),
    )
    id: Mapped[int] = mapped_column(primary_key=True)
    number: Mapped[str] = mapped_column(unique=True)
    supplier_id: Mapped[int] = mapped_column(ForeignKey("suppliers.id"), index=True)
    created_on: Mapped[date]
    expected_on: Mapped[date]
    status: Mapped[str] = mapped_column(server_default="emitida")
    """«recibida» también cuando se cierra con algo pendiente que ya no va a llegar."""
    reason: Mapped[str] = mapped_column(server_default="")
    notes: Mapped[str] = mapped_column(server_default="")
    supplier: Mapped[Supplier] = relationship(lazy="joined")
    lines: Mapped[list["PurchaseLine"]] = relationship(order_by="PurchaseLine.id", lazy="selectin")


class PurchaseLine(Base):
    __tablename__ = "purchase_lines"
    __table_args__ = (
        UniqueConstraint("order_id", "material_id"),
        CheckConstraint("quantity > 0", name="quantity"),
        CheckConstraint("unit_price >= 0", name="price"),
    )
    id: Mapped[int] = mapped_column(primary_key=True)
    order_id: Mapped[int] = mapped_column(ForeignKey("purchase_orders.id"))
    material_id: Mapped[int] = mapped_column(ForeignKey("materials.id"), index=True)
    quantity: Mapped[Decimal] = mapped_column(Amount)
    unit_price: Mapped[Decimal] = mapped_column(Amount)
    receipts: Mapped[list["Receipt"]] = relationship(order_by="Receipt.id", lazy="selectin")


class Receipt(Base):
    """Lo que llegó de una línea. Al guardarla entra también a almacén."""

    __tablename__ = "receipts"
    __table_args__ = (CheckConstraint("quantity > 0", name="quantity"),)
    id: Mapped[int] = mapped_column(primary_key=True)
    purchase_line_id: Mapped[int] = mapped_column(ForeignKey("purchase_lines.id"), index=True)
    quantity: Mapped[Decimal] = mapped_column(Amount)
    received_on: Mapped[date]
    note: Mapped[str] = mapped_column(server_default="")


class PurchaseRequest(Base):
    """Requerimiento: alguien necesita un material. Con `purchase_line_id` ya está en una orden."""

    __tablename__ = "purchase_requests"
    __table_args__ = (
        CheckConstraint("status IN ('pendiente', 'en_orden', 'atendido', 'rechazado')", name="status"),
        CheckConstraint("(status IN ('en_orden', 'atendido')) = (purchase_line_id IS NOT NULL)", name="ordered"),
        CheckConstraint("status <> 'rechazado' OR reason <> ''", name="reason"),
        CheckConstraint("quantity > 0", name="quantity"),
    )
    id: Mapped[int] = mapped_column(primary_key=True)
    material_id: Mapped[int] = mapped_column(ForeignKey("materials.id"), index=True)
    quantity: Mapped[Decimal] = mapped_column(Amount)
    needed_by: Mapped[date | None]
    note: Mapped[str] = mapped_column(server_default="")
    who: Mapped[str]
    asked_at: Mapped[datetime] = mapped_column(DateTime)
    status: Mapped[str] = mapped_column(server_default="pendiente")
    reason: Mapped[str] = mapped_column(server_default="")
    purchase_line_id: Mapped[int | None] = mapped_column(ForeignKey("purchase_lines.id"), index=True)
