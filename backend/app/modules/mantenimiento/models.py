from datetime import date, datetime

from sqlalchemy import CheckConstraint, DateTime, ForeignKey
from sqlalchemy.orm import Mapped, mapped_column, relationship

from app.db import Base


class Machine(Base):
    __tablename__ = "machines"
    __table_args__ = (
        CheckConstraint("btrim(code) <> ''", name="code"),
        CheckConstraint("btrim(name) <> ''", name="name"),
        CheckConstraint("every_days > 0", name="every_days"),
        CheckConstraint("(every_days IS NULL) = (due_from IS NULL)", name="due_from"),
    )
    id: Mapped[int] = mapped_column(primary_key=True)
    code: Mapped[str] = mapped_column(unique=True)
    name: Mapped[str]
    area_id: Mapped[int | None] = mapped_column(ForeignKey("areas.id"), index=True)
    every_days: Mapped[int | None]
    """Cada cuántos días le toca mantenimiento preventivo. Vacío es que no se programa."""
    due_from: Mapped[date | None]
    """Desde cuándo se cuenta: el último preventivo, o el día en que se fijó el plazo."""
    active: Mapped[bool] = mapped_column(server_default="true")


class MaintenanceOrder(Base):
    __tablename__ = "maintenance_orders"
    __table_args__ = (
        CheckConstraint("kind IN ('preventivo', 'correctivo')", name="kind"),
        CheckConstraint("status IN ('pendiente', 'en_curso', 'cerrada', 'anulada')", name="status"),
        CheckConstraint("btrim(problem) <> ''", name="problem"),
        CheckConstraint("(status IN ('cerrada', 'anulada')) = (closed_at IS NOT NULL)", name="closed"),
        CheckConstraint("status NOT IN ('cerrada', 'anulada') OR solution <> ''", name="solution"),
    )
    id: Mapped[int] = mapped_column(primary_key=True)
    number: Mapped[str] = mapped_column(unique=True)
    machine_id: Mapped[int] = mapped_column(ForeignKey("machines.id"), index=True)
    kind: Mapped[str]
    problem: Mapped[str]
    """La falla, o lo que hay que hacer."""
    stops: Mapped[bool]
    """La máquina no se puede usar mientras la orden siga abierta."""
    planned_on: Mapped[date]
    status: Mapped[str] = mapped_column(server_default="pendiente")
    solution: Mapped[str] = mapped_column(server_default="")
    """Qué se hizo, o por qué se anuló."""
    opened_at: Mapped[datetime] = mapped_column(DateTime)
    opened_by: Mapped[str]
    closed_at: Mapped[datetime | None] = mapped_column(DateTime)
    closed_by: Mapped[str] = mapped_column(server_default="")
    machine: Mapped[Machine] = relationship(lazy="joined")
