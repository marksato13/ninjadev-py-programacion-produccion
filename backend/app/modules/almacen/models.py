from datetime import date

from sqlalchemy import CheckConstraint, ForeignKey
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
