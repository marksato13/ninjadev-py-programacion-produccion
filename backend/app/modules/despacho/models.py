from datetime import date

from sqlalchemy import CheckConstraint, ForeignKey, Index, UniqueConstraint, text
from sqlalchemy.orm import Mapped, mapped_column, relationship

from app.db import Base


class Crew(Base):
    """Cuadrilla de instalación. Fuera del registro de filas: lleva el nombre y el teléfono de una persona."""

    __tablename__ = "crews"
    __table_args__ = (CheckConstraint("btrim(name) <> ''", name="name"),)
    id: Mapped[int] = mapped_column(primary_key=True)
    name: Mapped[str] = mapped_column(unique=True)
    lead: Mapped[str] = mapped_column(server_default="")
    phone: Mapped[str] = mapped_column(server_default="")
    active: Mapped[bool] = mapped_column(server_default="true")


class Dispatch(Base):
    """Una salida hacia un cliente, de un solo pedido. Fuera del registro de filas: lleva quién recibe y dónde."""

    __tablename__ = "dispatches"
    __table_args__ = (
        CheckConstraint("status IN ('programado', 'en_ruta', 'entregado', 'anulado')", name="status"),
        CheckConstraint("status <> 'anulado' OR reason <> ''", name="reason"),
        CheckConstraint("(status = 'entregado') = (delivered_on IS NOT NULL)", name="delivered"),
        CheckConstraint("btrim(address) <> ''", name="address"),
    )
    id: Mapped[int] = mapped_column(primary_key=True)
    number: Mapped[str] = mapped_column(unique=True)
    order_id: Mapped[int] = mapped_column(ForeignKey("customer_orders.id"), index=True)
    planned_on: Mapped[date]
    address: Mapped[str]
    receiver: Mapped[str] = mapped_column(server_default="")
    transport: Mapped[str] = mapped_column(server_default="")
    notes: Mapped[str] = mapped_column(server_default="")
    status: Mapped[str] = mapped_column(server_default="programado")
    reason: Mapped[str] = mapped_column(server_default="")
    delivered_on: Mapped[date | None]
    received_by: Mapped[str] = mapped_column(server_default="")
    lines: Mapped[list["DispatchLine"]] = relationship(order_by="DispatchLine.id", lazy="selectin")


class DispatchLine(Base):
    __tablename__ = "dispatch_lines"
    __table_args__ = (UniqueConstraint("dispatch_id", "line_id"), CheckConstraint("quantity > 0", name="quantity"))
    id: Mapped[int] = mapped_column(primary_key=True)
    dispatch_id: Mapped[int] = mapped_column(ForeignKey("dispatches.id"))
    line_id: Mapped[int] = mapped_column(ForeignKey("order_lines.id"), index=True)
    quantity: Mapped[int]


class Installation(Base):
    """Instalar en obra lo que llevó un despacho. Fuera del registro de filas: lleva quién dio la conformidad."""

    __tablename__ = "installations"
    __table_args__ = (
        CheckConstraint("status IN ('programada', 'en_curso', 'terminada', 'anulada')", name="status"),
        CheckConstraint("status <> 'anulada' OR reason <> ''", name="reason"),
        CheckConstraint("(status = 'terminada') = (finished_on IS NOT NULL)", name="finished"),
        CheckConstraint("ends_on >= starts_on", name="dates"),
        Index("uq_installations_dispatch_id", "dispatch_id", unique=True, postgresql_where=text("status <> 'anulada'")),
    )
    id: Mapped[int] = mapped_column(primary_key=True)
    number: Mapped[str] = mapped_column(unique=True)
    dispatch_id: Mapped[int] = mapped_column(ForeignKey("dispatches.id"))
    crew_id: Mapped[int] = mapped_column(ForeignKey("crews.id"), index=True)
    starts_on: Mapped[date]
    ends_on: Mapped[date]
    status: Mapped[str] = mapped_column(server_default="programada")
    reason: Mapped[str] = mapped_column(server_default="")
    notes: Mapped[str] = mapped_column(server_default="")
    finished_on: Mapped[date | None]
    accepted_by: Mapped[str] = mapped_column(server_default="")
    dispatch: Mapped[Dispatch] = relationship(lazy="joined")
    crew: Mapped[Crew] = relationship(lazy="joined")
