from datetime import date, datetime
from decimal import Decimal

from sqlalchemy import CheckConstraint, DateTime, ForeignKey, Numeric, UniqueConstraint
from sqlalchemy.orm import Mapped, mapped_column

from app.db import Base


class Delivery(Base):
    """Entrega parcial a almacén (RF-14, pregunta 9). Un disparador impide entregar más de lo pedido."""

    __tablename__ = "deliveries"
    __table_args__ = (CheckConstraint("quantity > 0", name="quantity"),)
    id: Mapped[int] = mapped_column(primary_key=True)
    line_id: Mapped[int] = mapped_column(ForeignKey("order_lines.id"), index=True)
    delivered_on: Mapped[date]
    quantity: Mapped[int]


Amount = Numeric(12, 2)


class Material(Base):
    """Lo que se guarda en almacén. La existencia no está aquí: es la suma de sus movimientos."""

    __tablename__ = "materials"
    __table_args__ = (
        CheckConstraint("btrim(code) <> ''", name="code"),
        CheckConstraint("btrim(name) <> ''", name="name"),
        CheckConstraint("btrim(unit) <> ''", name="unit"),
        CheckConstraint("min_stock >= 0", name="min_stock"),
    )
    id: Mapped[int] = mapped_column(primary_key=True)
    code: Mapped[str] = mapped_column(unique=True)
    name: Mapped[str]
    unit: Mapped[str]
    place: Mapped[str] = mapped_column(server_default="")
    min_stock: Mapped[Decimal] = mapped_column(Amount, server_default="0")
    active: Mapped[bool] = mapped_column(server_default="true")


class StockMove(Base):
    """Un movimiento no se corrige ni se borra: el error se arregla con un conteo."""

    __tablename__ = "stock_moves"
    __table_args__ = (
        CheckConstraint("kind IN ('entrada', 'salida', 'conteo')", name="kind"),
        CheckConstraint("(kind = 'entrada' AND quantity > 0) OR (kind = 'salida' AND quantity < 0) OR kind = 'conteo'", name="sign"),
    )
    id: Mapped[int] = mapped_column(primary_key=True)
    material_id: Mapped[int] = mapped_column(ForeignKey("materials.id"), index=True)
    kind: Mapped[str]
    quantity: Mapped[Decimal] = mapped_column(Amount)
    """Con signo: lo que sale es negativo; un conteo guarda la diferencia."""
    line_id: Mapped[int | None] = mapped_column(ForeignKey("order_lines.id"), index=True)
    at: Mapped[datetime] = mapped_column(DateTime)
    who: Mapped[str]
    note: Mapped[str] = mapped_column(server_default="")


class Reservation(Base):
    """Cuánto de un material necesita una O.P.P. y cuánto se le entregó ya."""

    __tablename__ = "reservations"
    __table_args__ = (
        UniqueConstraint("material_id", "line_id"),
        CheckConstraint("quantity > 0", name="quantity"),
        CheckConstraint("issued >= 0", name="issued"),
    )
    id: Mapped[int] = mapped_column(primary_key=True)
    material_id: Mapped[int] = mapped_column(ForeignKey("materials.id"))
    line_id: Mapped[int] = mapped_column(ForeignKey("order_lines.id"), index=True)
    quantity: Mapped[Decimal] = mapped_column(Amount)
    issued: Mapped[Decimal] = mapped_column(Amount, server_default="0")
