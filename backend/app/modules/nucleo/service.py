import json
from collections.abc import Iterable
from dataclasses import dataclass
from datetime import date, datetime, time, timedelta
from typing import Any

from sqlalchemy import func, select, text
from sqlalchemy.orm import Session

from app.errors import RuleError, not_found
from app.modules.cuentas.service import Account
from app.motor.plan import Cell, Moment, WorkDay

from .models import Area, AreaStaffing, Change, ChangeRow, FamilyStep, Holiday, ProductFamily, Setting, WorkPeriod, WorkSchedule

LOCK = 7151


# ---------- Cambios (RNF-03) ----------


def lock(db: Session, *, shared: bool = False) -> None:
    """Un cambio cada vez: quien llega después ve el programa ya actualizado.

    Compartido, para leer: varias personas a la vez, pero nunca con un cambio a medias.
    """
    db.execute(text(f"SELECT pg_advisory_xact_lock{'_shared' if shared else ''}(:key)"), {"key": LOCK})


def version(db: Session) -> int:
    return db.scalar(select(func.max(Change.id))) or 0


def record(db: Session, user: Account | None, kind: str, summary: str, reason: str = "", undoes: int | None = None) -> Change:
    """Abre un cambio: las filas que se toquen después en esta transacción quedan anotadas con él."""
    change = Change(
        user_id=user.id if user else None, who=user.name if user else "Sistema",
        kind=kind, summary=summary, reason=reason, undoes=undoes,
    )
    db.add(change)
    db.flush()
    db.execute(text("SELECT set_config('app.change_id', :id, true)"), {"id": str(change.id)})
    return change


def check_rules(db: Session) -> None:
    """Comprueba ya las reglas que la base deja para el final, para responder con su error."""
    db.flush()
    db.execute(text("SET CONSTRAINTS ALL IMMEDIATE"))
    db.execute(text("SET CONSTRAINTS ALL DEFERRED"))


def undo(db: Session, user: Account, change_id: int) -> Change:
    """Devuelve las filas a como estaban. Solo el último cambio, y solo quien lo hizo."""
    change = db.get(Change, change_id)
    if change is None:
        raise not_found("ese cambio")
    if change.user_id != user.id:
        raise RuleError(403, "Solo puede deshacerlo quien hizo el cambio.")
    if change.id != version(db) or change.kind == "deshacer":
        raise RuleError(409, "Ya hubo otro cambio después: no se puede deshacer.")
    rows = db.scalars(select(ChangeRow).where(ChangeRow.change_id == change_id).order_by(ChangeRow.id.desc())).all()
    result = record(db, user, "deshacer", f"Se deshizo: {change.summary}", undoes=change_id)
    known = set(ChangeRow.metadata.tables)
    for row in rows:
        if row.table_name not in known:
            raise RuntimeError(f"Tabla desconocida en el registro: {row.table_name}")
        table = f'"{row.table_name}"'
        if row.op == "INSERT":
            db.execute(text(f"DELETE FROM {table} WHERE id = :id"), {"id": row.row_id})
            continue
        columns = ", ".join(f'"{name}"' for name in row.old)
        source = f"SELECT {columns} FROM jsonb_populate_record(NULL::{table}, CAST(:old AS jsonb))"
        values = {"old": json.dumps(row.old), "id": row.row_id}
        if row.op == "DELETE":
            db.execute(text(f"INSERT INTO {table} ({columns}) {source}"), {"old": values["old"]})
        else:
            db.execute(text(f"UPDATE {table} SET ({columns}) = ({source}) WHERE id = :id"), values)
    db.expire_all()
    return result


def log(db: Session, limit: int = 40) -> list[Change]:
    kinds = ("pedido", "reprogramacion", "plantilla", "deshacer")
    return list(db.scalars(select(Change).where(Change.kind.in_(kinds)).order_by(Change.id.desc()).limit(limit)))


# ---------- Áreas, familias y valores ----------


@dataclass(frozen=True)
class Family:
    id: int
    code: str
    name: str
    route: tuple[str, ...]


def areas(db: Session) -> list[Area]:
    return list(db.scalars(select(Area).order_by(Area.position)))


def area(db: Session, code: str) -> Area:
    found = db.scalar(select(Area).where(Area.code == code))
    if found is None:
        raise not_found(f"el área «{code}»")
    return found


def families(db: Session) -> list[Family]:
    routes: dict[int, list[str]] = {}
    steps = select(FamilyStep.family_id, Area.code).join(Area, Area.id == FamilyStep.area_id).order_by(FamilyStep.position)
    for family_id, code in db.execute(steps):
        routes.setdefault(family_id, []).append(code)
    found = db.scalars(select(ProductFamily).order_by(ProductFamily.position))
    return [Family(f.id, f.code, f.name, tuple(routes.get(f.id, ()))) for f in found]


def settings(db: Session) -> dict[str, Any]:
    return dict(db.execute(select(Setting.key, Setting.value)).all())


# ---------- Calendario y dotación ----------


def moment(now: datetime) -> Moment:
    return Moment(now.date(), now.hour * 60 + now.minute)


def monday(day: date) -> date:
    return day - timedelta(days=day.weekday())


def calendar(db: Session, first: date, last: date) -> list[WorkDay]:
    """Todos los días del intervalo con el horario que regía en cada uno (RN-09)."""
    schedules = db.scalars(select(WorkSchedule).where(WorkSchedule.valid_from <= last).order_by(WorkSchedule.valid_from.desc())).all()
    periods: dict[tuple[int, int], list[tuple[int, int]]] = {}
    for p in db.scalars(select(WorkPeriod).order_by(WorkPeriod.starts)):
        periods.setdefault((p.schedule_id, p.weekday), []).append((_clock(p.starts), _clock(p.ends)))
    closed = set(db.scalars(select(Holiday.day).where(Holiday.day.between(first, last))))
    days = []
    for n in range((last - first).days + 1):
        day = first + timedelta(days=n)
        rule = next((s.id for s in schedules if s.valid_from <= day), None)
        works = rule is not None and day not in closed
        days.append(WorkDay(day, tuple(periods.get((rule, day.weekday()), ())) if works else ()))  # type: ignore[arg-type]
    return days


def _clock(value: time) -> int:
    return value.hour * 60 + value.minute


def staffing(db: Session, days: Iterable[date]) -> dict[Cell, int]:
    """Plantilla de cada área en cada día, según la vigencia de cada cambio (RN-10)."""
    changes: dict[str, list[tuple[date, int]]] = {}
    query = (
        select(Area.code, AreaStaffing.valid_from, AreaStaffing.people)
        .join(Area, Area.id == AreaStaffing.area_id).order_by(AreaStaffing.valid_from.desc())
    )
    for code, valid_from, people in db.execute(query):
        changes.setdefault(code, []).append((valid_from, people))
    return {
        (code, day): next((people for since, people in history if since <= day), 0)
        for code, history in changes.items() for day in days
    }


def set_staffing(db: Session, user: Account, code: str, people: int, valid_from: date, today: date) -> Change:
    if valid_from < today:
        raise RuleError(422, "La plantilla se cambia desde hoy o después: lo pasado no se altera.")
    target = area(db, code)
    change = record(db, user, "plantilla", f"{target.name}: {people} en plantilla desde el {valid_from:%d/%m/%Y}.")
    row = db.scalar(select(AreaStaffing).where(AreaStaffing.area_id == target.id, AreaStaffing.valid_from == valid_from))
    if row is None:
        db.add(AreaStaffing(area_id=target.id, valid_from=valid_from, people=people))
    else:
        row.people = people
    return change
