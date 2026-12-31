from datetime import date, datetime, time
from typing import Any

from sqlalchemy import CheckConstraint, DateTime, ForeignKey, UniqueConstraint, func
from sqlalchemy.dialects.postgresql import JSONB
from sqlalchemy.orm import Mapped, mapped_column

from app.db import Base


class Area(Base):
    __tablename__ = "areas"
    id: Mapped[int] = mapped_column(primary_key=True)
    code: Mapped[str] = mapped_column(unique=True)
    name: Mapped[str] = mapped_column(unique=True)
    position: Mapped[int]


class AreaStaffing(Base):
    """RN-10: cada cambio rige desde una fecha y no altera los días anteriores."""

    __tablename__ = "area_staffing"
    __table_args__ = (UniqueConstraint("area_id", "valid_from"), CheckConstraint("people >= 0", name="people"))
    id: Mapped[int] = mapped_column(primary_key=True)
    area_id: Mapped[int] = mapped_column(ForeignKey("areas.id"))
    people: Mapped[int]
    valid_from: Mapped[date]


class WorkSchedule(Base):
    """RN-09: horario semanal con vigencia. Preguntas 5 y 16."""

    __tablename__ = "work_schedules"
    id: Mapped[int] = mapped_column(primary_key=True)
    valid_from: Mapped[date] = mapped_column(unique=True)


class WorkPeriod(Base):
    __tablename__ = "work_periods"
    __table_args__ = (
        UniqueConstraint("schedule_id", "weekday", "starts"),
        CheckConstraint("weekday BETWEEN 0 AND 6", name="weekday"),
        CheckConstraint("starts < ends", name="order"),
    )
    id: Mapped[int] = mapped_column(primary_key=True)
    schedule_id: Mapped[int] = mapped_column(ForeignKey("work_schedules.id", ondelete="CASCADE"))
    weekday: Mapped[int]
    """0 es lunes."""
    starts: Mapped[time]
    ends: Mapped[time]


class Holiday(Base):
    """Vacía hasta que la persona cliente diga qué feriados se trabajan (pregunta 5)."""

    __tablename__ = "holidays"
    id: Mapped[int] = mapped_column(primary_key=True)
    day: Mapped[date] = mapped_column(unique=True)
    name: Mapped[str]


class ProductFamily(Base):
    __tablename__ = "product_families"
    id: Mapped[int] = mapped_column(primary_key=True)
    code: Mapped[str] = mapped_column(unique=True)
    name: Mapped[str] = mapped_column(unique=True)
    position: Mapped[int]


class FamilyStep(Base):
    """Ruta de áreas de cada familia. Provisional: pregunta 2."""

    __tablename__ = "family_steps"
    __table_args__ = (UniqueConstraint("family_id", "position"), UniqueConstraint("family_id", "area_id"))
    id: Mapped[int] = mapped_column(primary_key=True)
    family_id: Mapped[int] = mapped_column(ForeignKey("product_families.id", ondelete="CASCADE"))
    area_id: Mapped[int] = mapped_column(ForeignKey("areas.id"))
    position: Mapped[int]


class Setting(Base):
    """Valores provisionales. Los que dependen de la persona cliente llevan el número de su pregunta."""

    __tablename__ = "settings"
    id: Mapped[int] = mapped_column(primary_key=True)
    key: Mapped[str] = mapped_column(unique=True)
    value: Mapped[Any] = mapped_column(JSONB)
    question: Mapped[int | None]
    description: Mapped[str]


class Change(Base):
    """Registro de cambios (RNF-03). El último `id` de producción es también la versión del programa."""

    __tablename__ = "changes"
    id: Mapped[int] = mapped_column(primary_key=True)
    at: Mapped[datetime] = mapped_column(DateTime(timezone=True), server_default=func.clock_timestamp())
    user_id: Mapped[int | None] = mapped_column(ForeignKey("users.id"))
    who: Mapped[str]
    area: Mapped[str] = mapped_column(server_default="produccion")
    """Área que lo hizo. El programa solo cambia de versión con los de producción."""
    kind: Mapped[str]
    summary: Mapped[str]
    reason: Mapped[str] = mapped_column(server_default="")
    undoes: Mapped[int | None] = mapped_column(ForeignKey("changes.id"), unique=True)


class ChangeRow(Base):
    """Fila antes y después de cada cambio. La escribe un disparador, no la aplicación."""

    __tablename__ = "change_rows"
    __table_args__ = (CheckConstraint("op IN ('INSERT', 'UPDATE', 'DELETE')", name="op"),)
    id: Mapped[int] = mapped_column(primary_key=True)
    change_id: Mapped[int | None] = mapped_column(ForeignKey("changes.id"), index=True)
    """Vacío si alguien tocó la base por fuera de la aplicación."""
    table_name: Mapped[str]
    row_id: Mapped[int]
    op: Mapped[str]
    old: Mapped[Any | None] = mapped_column(JSONB)
    new: Mapped[Any | None] = mapped_column(JSONB)
