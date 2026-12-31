"""Calidad: qué se revisa, inspecciones por O.P.P. y no conformidades."""

from collections.abc import Mapping
from dataclasses import dataclass
from datetime import datetime

from sqlalchemy import func, select
from sqlalchemy.orm import Session

from app.errors import RuleError, not_found
from app.modules.cuentas.service import Account
from app.modules.nucleo import service as nucleo
from app.modules.pedidos.service import Line

from .models import CheckItem, Inspection, InspectionResult, Nonconformity

AREA = "calidad"


@dataclass
class Quality:
    """Cuentas de una O.P.P. Lo reparado y lo descartado vuelve a estar por revisar."""

    approved: int = 0
    open: int = 0

    def pending(self, line: Line) -> int:
        return max(line.quantity - self.approved - self.open, 0)


# ---------- Qué se revisa ----------


def checklist(db: Session) -> list[CheckItem]:
    return list(db.scalars(select(CheckItem).order_by(CheckItem.id)))


def _applies(db: Session, line: Line) -> dict[int, str]:
    return {c.id: c.text for c in checklist(db) if c.active and c.family_id in (None, line.family_id)}


def save_check(db: Session, user: Account, item_id: int | None, *, family_id: int | None, text: str, active: bool) -> nucleo.Change:
    items = {c.id: c for c in checklist(db)}
    if item_id and item_id not in items:
        raise not_found("ese punto de revisión")
    if family_id and family_id not in {f.id for f in nucleo.families(db)}:
        raise not_found("esa familia")
    # Dos puntos iguales caerían en la misma inspección si comparten familia o uno vale para todas.
    if any(c.text.lower() == text.lower() and c.id != item_id and (c.family_id == family_id or None in (c.family_id, family_id)) for c in items.values()):
        raise RuleError(409, "Ese punto ya está en la lista.")
    change = nucleo.record(db, user, "revision", f"Punto de revisión {'corregido' if item_id else 'añadido'}: {text}", area=AREA)
    item = items[item_id] if item_id else CheckItem()
    item.family_id, item.text, item.active = family_id, text, active
    db.add(item)
    return change


# ---------- Inspecciones ----------


def inspections(db: Session) -> list[Inspection]:
    return list(db.scalars(select(Inspection).order_by(Inspection.id.desc())))


def issues(db: Session) -> list[Nonconformity]:
    return list(db.scalars(select(Nonconformity).order_by(Nonconformity.id.desc())))


def by_line(db: Session) -> dict[int, Quality]:
    """Por O.P.P., lo aprobado y lo que espera una decisión."""
    result: dict[int, Quality] = {}
    for line_id, passed in db.execute(select(Inspection.line_id, func.sum(Inspection.passed)).group_by(Inspection.line_id)):
        result[line_id] = Quality(approved=passed)
    for issue in issues(db):
        if issue.outcome is None:
            result[issue.inspection.line_id].open += issue.quantity
        elif issue.outcome == "aceptado":
            result[issue.inspection.line_id].approved += issue.quantity
    return result


def inspect(
    db: Session, user: Account, now: datetime, line: Line, *, quantity: int, passed: int, results: Mapping[int, bool], problem: str, note: str,
) -> nucleo.Change:
    """Anota una inspección. Lo que no pasa abre una no conformidad en el mismo cambio."""
    if line.status == "pendiente":
        raise RuleError(409, f"{line.code} todavía no empieza en producción.")
    pending = by_line(db).get(line.id, Quality()).pending(line)
    if quantity > pending:
        raise RuleError(409, f"De {line.code} quedan {pending} por revisar." if pending else f"{line.code} ya no tiene unidades por revisar.")
    if passed > quantity:
        raise RuleError(422, "No pueden pasar más unidades de las que se revisaron.")
    items = _applies(db, line)
    if set(results) != set(items):
        raise RuleError(409, "La lista de revisión cambió. Ábrela otra vez.")
    failed = quantity - passed
    if failed and not problem:
        raise RuleError(422, "Escribe qué tienen las unidades que no pasan.")
    if not failed and not all(results.values()):
        raise RuleError(422, "Si un punto no cumple, alguna unidad no pasa.")
    change = nucleo.record(db, user, "inspeccion", f"{line.code}: {quantity} revisadas, {passed} aprobadas.", problem or note, area=AREA)
    item = Inspection(line_id=line.id, quantity=quantity, passed=passed, at=now, who=user.name, note=note)
    item.results = [InspectionResult(text=items[i], ok=ok) for i, ok in results.items()]
    db.add(item)
    db.flush()
    if failed:
        number = f"NC-{(db.scalar(select(func.max(Nonconformity.id))) or 0) + 1:04d}"
        db.add(Nonconformity(number=number, inspection_id=item.id, quantity=failed, problem=problem))
    return change


def close(db: Session, user: Account, now: datetime, issue_id: int, outcome: str, resolution: str) -> nucleo.Change:
    item = db.get(Nonconformity, issue_id)
    if item is None:
        raise not_found("esa no conformidad")
    if item.outcome:
        raise RuleError(409, f"{item.number} ya está cerrada.")
    change = nucleo.record(db, user, "no_conformidad", f"{item.number}: {outcome}.", resolution, area=AREA)
    item.outcome, item.resolution, item.closed_at, item.closed_by = outcome, resolution, now, user.name
    return change
