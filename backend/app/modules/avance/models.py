from decimal import Decimal

from sqlalchemy import CheckConstraint, ForeignKey, Numeric
from sqlalchemy.orm import Mapped, mapped_column

from app.db import Base


class Progress(Base):
    """Avance de un bloque (RF-08) y sus minutos reales de reloj (RF-19)."""

    __tablename__ = "progress"
    __table_args__ = (
        CheckConstraint("pct BETWEEN 0 AND 100", name="pct"),
        CheckConstraint("actual_minutes >= 0", name="actual_minutes"),
    )
    id: Mapped[int] = mapped_column(primary_key=True)
    block_id: Mapped[int] = mapped_column(ForeignKey("blocks.id"), unique=True)
    pct: Mapped[int]
    actual_minutes: Mapped[Decimal | None] = mapped_column(Numeric(8, 2))
