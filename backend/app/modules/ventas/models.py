from datetime import datetime

from sqlalchemy import CheckConstraint, DateTime
from sqlalchemy.orm import Mapped, mapped_column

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
