import json
from collections.abc import Iterable
from dataclasses import dataclass
from datetime import date, datetime, time, timedelta
from typing import Any

from sqlalchemy import func, select, text
from sqlalchemy.orm import Session, aliased

from app.errors import RuleError, not_found
from app.modules.cuentas.service import Account
from app.motor.plan import Cell, Moment, WorkDay

from .models import Area, AreaStaffing, Change, ChangeRow, FamilyStep, Holiday, ProductFamily, Setting, WorkPeriod, WorkSchedule

LOCK = 7151
PRODUCTION = "produccion"


# ---------- Cambios (RNF-03) ----------


def lock(db: Session, *, shared: bool = False) -> None:
    """Un cambio cada vez: quien llega después ve el programa ya actualizado.

    Compartido, para leer: varias personas a la vez, pero nunca con un cambio a medias.
    """
    db.execute(text(f"SELECT pg_advisory_xact_lock{'_shared' if shared else ''}(:key)"), {"key": LOCK})


def version(db: Session) -> int:
    """La del programa: lo que se guarda en otras áreas no la mueve."""
    return db.scalar(select(func.max(Change.id)).where(Change.area == PRODUCTION)) or 0


def pulse(db: Session) -> int:
    """Sube con cualquier cambio, sea del área que sea."""
    return db.scalar(select(func.max(Change.id))) or 0


def record(
    db: Session, user: Account | None, kind: str, summary: str, reason: str = "", undoes: int | None = None, *, area: str = PRODUCTION,
) -> Change:
    """Abre un cambio: las filas que se toquen después en esta transacción quedan anotadas con él."""
    change = Change(
        user_id=user.id if user else None, who=user.name if user else "Sistema",
        area=area, kind=kind, summary=summary, reason=reason, undoes=undoes,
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


def _touched_later(db: Session, change_id: int) -> bool:
    """Si otra área cambió después alguna de esas mismas filas."""
    old, new = aliased(ChangeRow), aliased(ChangeRow)
    same = select(new.id).join(old, (old.table_name == new.table_name) & (old.row_id == new.row_id))
    return db.scalar(same.where(old.change_id == change_id, new.change_id > change_id).limit(1)) is not None


def undo(db: Session, user: Account, change_id: int) -> Change:
    """Devuelve las filas a como estaban. Solo el último cambio de producción, y solo quien lo hizo."""
    change = db.get(Change, change_id)
    if change is None:
        raise not_found("ese cambio")
    if change.user_id != user.id:
        raise RuleError(403, "Solo puede deshacerlo quien hizo el cambio.")
    if change.area != PRODUCTION:
        raise RuleError(409, "Este cambio no se puede deshacer.")
    if change.id != version(db) or change.kind == "deshacer" or _touched_later(db, change_id):
        raise RuleError(409, "Ya hubo otro cambio después: no se puede deshacer.")
    rows = db.scalars(select(ChangeRow).where(ChangeRow.change_id == change_id).order_by(ChangeRow.id.desc())).all()
    if not rows:
        raise RuleError(409, "Este cambio no se puede deshacer.")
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
    kinds = ("pedido", "edicion", "anulacion", "reprogramacion", "plantilla", "feriado", "deshacer")
    return list(db.scalars(select(Change).where(Change.kind.in_(kinds)).order_by(Change.id.desc()).limit(limit)))


def history(db: Session, *, areas: Iterable[str], before: int | None, kind: str | None, limit: int) -> list[Change]:
    """El registro de esas áreas, de lo último a lo primero (RNF-03)."""
    query = select(Change).where(Change.area.in_(areas)).order_by(Change.id.desc()).limit(limit)
    if before is not None:
        query = query.where(Change.id < before)
    if kind:
        query = query.where(Change.kind == kind)
    return list(db.scalars(query))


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


def set_value(db: Session, key: str, value: Any) -> None:
    db.scalars(select(Setting).where(Setting.key == key)).one().value = value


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


def next_work_day(db: Session, today: date) -> date | None:
    """El siguiente día con turno, si lo hay en el mes que viene."""
    return next((d.day for d in calendar(db, today + timedelta(days=1), today + timedelta(days=31)) if d.minutes), None)


def holidays(db: Session) -> list[Holiday]:
    return list(db.scalars(select(Holiday).order_by(Holiday.day)))


def add_holiday(db: Session, user: Account, day: date, name: str, today: date) -> Change:
    """Un día sin turno (RN-09). El trabajo que ya tenía no se mueve solo: se ve como sobrecarga y se reprograma."""
    if day <= today:
        raise RuleError(422, "Un feriado se pone desde mañana: lo de hoy y lo pasado no se altera.")
    if db.scalar(select(Holiday.id).where(Holiday.day == day)):
        raise RuleError(409, f"El {day:%d/%m/%Y} ya es feriado.")
    if not calendar(db, day, day)[0].minutes:
        raise RuleError(422, f"El {day:%d/%m/%Y} ya no se trabaja según el horario.")
    change = record(db, user, "feriado", f"{day:%d/%m/%Y} sin trabajo: {name}.")
    db.add(Holiday(day=day, name=name))
    return change


def remove_holiday(db: Session, user: Account, holiday_id: int, today: date) -> Change:
    row = db.get(Holiday, holiday_id)
    if row is None:
        raise not_found("ese feriado")
    if row.day <= today:
        raise RuleError(422, "Ese feriado ya pasó o es hoy: se queda como está.")
    change = record(db, user, "feriado", f"{row.day:%d/%m/%Y} vuelve a trabajarse: ya no es feriado ({row.name}).")
    db.delete(row)
    return change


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
