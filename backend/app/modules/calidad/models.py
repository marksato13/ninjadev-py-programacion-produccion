from datetime import datetime

from sqlalchemy import CheckConstraint, DateTime, ForeignKey, UniqueConstraint
from sqlalchemy.orm import Mapped, mapped_column, relationship

from app.db import Base


class CheckItem(Base):
    """Un punto que se revisa. Sin familia vale para todos los productos."""

    __tablename__ = "check_items"
    __table_args__ = (CheckConstraint("btrim(text) <> ''", name="text"),)
    id: Mapped[int] = mapped_column(primary_key=True)
    family_id: Mapped[int | None] = mapped_column(ForeignKey("product_families.id"), index=True)
    text: Mapped[str]
    active: Mapped[bool] = mapped_column(server_default="true")


class Inspection(Base):
    """Unidades de una O.P.P. que se revisaron juntas. No se corrige: se vuelve a revisar."""

    __tablename__ = "inspections"
    __table_args__ = (CheckConstraint("quantity > 0 AND passed BETWEEN 0 AND quantity", name="passed"),)
    id: Mapped[int] = mapped_column(primary_key=True)
    line_id: Mapped[int] = mapped_column(ForeignKey("order_lines.id"), index=True)
    quantity: Mapped[int]
    passed: Mapped[int]
    at: Mapped[datetime] = mapped_column(DateTime)
    who: Mapped[str]
    note: Mapped[str] = mapped_column(server_default="")
    results: Mapped[list["InspectionResult"]] = relationship(order_by="InspectionResult.id", lazy="selectin")


class InspectionResult(Base):
    """Guarda el texto del punto: si la lista cambia, lo revisado no."""

    __tablename__ = "inspection_results"
    __table_args__ = (UniqueConstraint("inspection_id", "text"),)
    id: Mapped[int] = mapped_column(primary_key=True)
    inspection_id: Mapped[int] = mapped_column(ForeignKey("inspections.id"))
    text: Mapped[str]
    ok: Mapped[bool]


class Nonconformity(Base):
    """Unidades que no pasaron una inspección, y qué se hizo con ellas."""

    __tablename__ = "nonconformities"
    __table_args__ = (
        CheckConstraint("quantity > 0", name="quantity"),
        CheckConstraint("btrim(problem) <> ''", name="problem"),
        CheckConstraint("outcome IN ('reparado', 'aceptado', 'descartado')", name="outcome"),
        CheckConstraint("(outcome IS NULL) = (closed_at IS NULL)", name="closed"),
    )
    id: Mapped[int] = mapped_column(primary_key=True)
    number: Mapped[str] = mapped_column(unique=True)
    inspection_id: Mapped[int] = mapped_column(ForeignKey("inspections.id"), unique=True)
    quantity: Mapped[int]
    problem: Mapped[str]
    outcome: Mapped[str | None]
    """Reparado o descartado: esas unidades vuelven a revisarse. Aceptado: cuentan como aprobadas."""
    resolution: Mapped[str] = mapped_column(server_default="")
    closed_at: Mapped[datetime | None] = mapped_column(DateTime)
    closed_by: Mapped[str] = mapped_column(server_default="")
    inspection: Mapped[Inspection] = relationship(lazy="joined")
