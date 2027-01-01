from datetime import date

from sqlalchemy import CheckConstraint, ForeignKey
from sqlalchemy.orm import Mapped, mapped_column

from app.db import Base


class CustomerOrder(Base):
    """Pedido de venta. Su número llega de fuera y coincide entre documentos (RN-06)."""

    __tablename__ = "customer_orders"
    __table_args__ = (
        CheckConstraint("btrim(number) <> ''", name="number"),
        CheckConstraint("priority IN ('normal', 'alta')", name="priority"),
        CheckConstraint("(cancelled_on IS NULL) = (btrim(cancel_reason) = '')", name="cancelled"),
    )
    id: Mapped[int] = mapped_column(primary_key=True)
    number: Mapped[str] = mapped_column(unique=True)
    quote: Mapped[str] = mapped_column(server_default="")
    customer: Mapped[str] = mapped_column(server_default="")
    priority: Mapped[str] = mapped_column(server_default="normal")
    commercial_date: Mapped[date]
    planned_date: Mapped[date]
    cancelled_on: Mapped[date | None]
    """Un pedido anulado no se borra: sus O.P.P. dejan de contar y conserva su número."""
    cancel_reason: Mapped[str] = mapped_column(server_default="")


class OrderLine(Base):
    """Una línea del pedido es una O.P.P. (RN-06). Su código entra como dato: pregunta 7."""

    __tablename__ = "order_lines"
    __table_args__ = (
        CheckConstraint("btrim(code) <> ''", name="code"),
        CheckConstraint("btrim(product) <> ''", name="product"),
        CheckConstraint("quantity > 0", name="quantity"),
        CheckConstraint("status IN ('pendiente', 'en_proceso', 'culminado', 'entregado')", name="status"),
    )
    id: Mapped[int] = mapped_column(primary_key=True)
    order_id: Mapped[int] = mapped_column(ForeignKey("customer_orders.id"), index=True)
    code: Mapped[str] = mapped_column(unique=True)
    product: Mapped[str]
    quantity: Mapped[int]
    family_id: Mapped[int] = mapped_column(ForeignKey("product_families.id"))
    status: Mapped[str] = mapped_column(server_default="pendiente")
    """RN-08."""
    commercial_date: Mapped[date | None]
    """Solo si esta línea tiene una fecha distinta de la del pedido."""
    planned_date: Mapped[date | None]
