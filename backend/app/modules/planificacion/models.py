from datetime import date, datetime
from decimal import Decimal

from sqlalchemy import CheckConstraint, DateTime, ForeignKey, Index, Numeric, UniqueConstraint, text
from sqlalchemy.orm import Mapped, mapped_column

from app.db import Base

SLOT = "(slot_start IS NULL) = (slot_end IS NULL) AND slot_start >= 0 AND slot_start <= slot_end"


class ActivityType(Base):
    """Catálogo de actividades por área (RF-15). El código lo pondrá la empresa."""

    __tablename__ = "activity_types"
    __table_args__ = (UniqueConstraint("area_id", "name"), CheckConstraint("btrim(name) <> ''", name="name"))
    id: Mapped[int] = mapped_column(primary_key=True)
    code: Mapped[str | None] = mapped_column(unique=True)
    area_id: Mapped[int] = mapped_column(ForeignKey("areas.id"))
    name: Mapped[str]


class Activity(Base):
    """Actividad del desglose de una O.P.P. (RF-03).

    RN-01: guarda minutos y tipo, nunca el total. Por lote, el total no depende de la cantidad.
    """

    __tablename__ = "activities"
    __table_args__ = (
        UniqueConstraint("line_id", "position"),
        CheckConstraint("kind IN ('por_unidad', 'por_lote')", name="kind"),
        CheckConstraint("minutes > 0", name="minutes"),
        CheckConstraint("units > 0", name="units"),
    )
    id: Mapped[int] = mapped_column(primary_key=True)
    line_id: Mapped[int] = mapped_column(ForeignKey("order_lines.id"))
    type_id: Mapped[int] = mapped_column(ForeignKey("activity_types.id"))
    position: Mapped[int]
    """Orden dentro de la O.P.P. (RN-03)."""
    kind: Mapped[str]
    minutes: Mapped[Decimal] = mapped_column(Numeric(14, 6))
    """De una persona: por unidad o por el lote entero, según `kind`."""
    units: Mapped[int | None]
    """Unidades que cubre, si no son todas las de la línea."""
    lot: Mapped[str] = mapped_column(server_default="")


class Block(Base):
    """Trozo de una actividad puesto en un día: el programa vigente (RN-02, RF-04)."""

    __tablename__ = "blocks"
    __table_args__ = (
        CheckConstraint("minutes > 0", name="minutes"),
        CheckConstraint("people >= 0", name="people"),
        CheckConstraint(SLOT, name="slot"),
        Index(None, "day"),
    )
    id: Mapped[int] = mapped_column(primary_key=True)
    activity_id: Mapped[int] = mapped_column(ForeignKey("activities.id"), index=True)
    day: Mapped[date]
    minutes: Mapped[int]
    people: Mapped[int]
    position: Mapped[int]
    """Orden dentro de su área y día."""
    slot_start: Mapped[int | None]
    """Horario ya vivido: al reprogramar se fija para no reescribir lo que pasó."""
    slot_end: Mapped[int | None]


class BaselineBlock(Base):
    """Plan original, para medir contra él aunque se reprograme (RN-13, pregunta 19)."""

    __tablename__ = "baseline_blocks"
    __table_args__ = (CheckConstraint("minutes > 0", name="minutes"), CheckConstraint(SLOT, name="slot"))
    id: Mapped[int] = mapped_column(primary_key=True)
    activity_id: Mapped[int] = mapped_column(ForeignKey("activities.id"), index=True)
    day: Mapped[date]
    minutes: Mapped[int]
    people: Mapped[int]
    slot_start: Mapped[int]
    slot_end: Mapped[int]


class Reschedule(Base):
    """Cada reprogramación confirmada: desde cuándo rige, cómo y por qué (RF-05, RN-13)."""

    __tablename__ = "reschedules"
    __table_args__ = (
        CheckConstraint("mode IN ('primero', 'extra', 'fecha')", name="mode"),
        CheckConstraint("btrim(reason) <> ''", name="reason"),
    )
    id: Mapped[int] = mapped_column(primary_key=True)
    change_id: Mapped[int] = mapped_column(ForeignKey("changes.id"), unique=True)
    line_id: Mapped[int] = mapped_column(ForeignKey("order_lines.id"))
    mode: Mapped[str]
    starts_on: Mapped[date]
    starts_at: Mapped[int]
    """Minutos desde la medianoche."""
    reason: Mapped[str]
    moved: Mapped[int]
    added_overtime: Mapped[int]


class Attendance(Base):
    """Personas presentes un día, solo donde difieren de la plantilla (RF-18)."""

    __tablename__ = "attendance"
    __table_args__ = (UniqueConstraint("area_id", "day"), CheckConstraint("people >= 0", name="people"))
    id: Mapped[int] = mapped_column(primary_key=True)
    area_id: Mapped[int] = mapped_column(ForeignKey("areas.id"))
    day: Mapped[date]
    people: Mapped[int]


class Overtime(Base):
    """Minutos-persona extra aprobados. Se cuentan aparte de la capacidad (RN-09, pregunta 5)."""

    __tablename__ = "overtime"
    __table_args__ = (UniqueConstraint("area_id", "day"), CheckConstraint("minutes >= 0", name="minutes"))
    id: Mapped[int] = mapped_column(primary_key=True)
    area_id: Mapped[int] = mapped_column(ForeignKey("areas.id"))
    day: Mapped[date]
    minutes: Mapped[int]


class WaitReason(Base):
    __tablename__ = "wait_reasons"
    id: Mapped[int] = mapped_column(primary_key=True)
    name: Mapped[str] = mapped_column(unique=True)
    position: Mapped[int]
    needs_detail: Mapped[bool] = mapped_column(server_default=text("false"))


class Wait(Base):
    """Actividad parada, con motivo (RF-10). Lo que dura es tiempo muerto (RN-04)."""

    __tablename__ = "waits"
    __table_args__ = (
        CheckConstraint("closed_at >= opened_at", name="closed"),
        CheckConstraint("(closed_at IS NULL) = (lost_minutes IS NULL) AND lost_minutes >= 0", name="lost"),
        Index("uq_waits_open", "block_id", unique=True, postgresql_where=text("closed_at IS NULL")),
    )
    id: Mapped[int] = mapped_column(primary_key=True)
    block_id: Mapped[int] = mapped_column(ForeignKey("blocks.id"), index=True)
    reason_id: Mapped[int] = mapped_column(ForeignKey("wait_reasons.id"))
    detail: Mapped[str] = mapped_column(server_default="")
    opened_at: Mapped[datetime] = mapped_column(DateTime(timezone=True))
    expected_on: Mapped[date]
    closed_at: Mapped[datetime | None] = mapped_column(DateTime(timezone=True))
    lost_minutes: Mapped[int | None]
