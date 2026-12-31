"""Avisos y resumen de la semana como texto, para el correo. Solo calcula: aquí no interviene ninguna IA (RNF-01)."""

from collections.abc import Callable
from dataclasses import dataclass
from datetime import date, datetime, timedelta

from sqlalchemy.orm import Session

from app.modules.almacen import service as almacen
from app.modules.avance import service as avance
from app.modules.nucleo import service as nucleo
from app.modules.planificacion import service as planificacion
from app.motor import indicadores
from app.motor import plan as motor

from .service import WEEKDAYS, sheet

URGENT = ("No llega a su fecha", "No cabe", "En espera", "Atrasado", "En riesgo")


def _number(value: float, digits: int) -> str:
    return f"{value:,.{digits}f}".translate(str.maketrans(",.", ".,"))


def hours(minutes: float) -> str:
    return f"{_number(minutes / 60, 1).removesuffix(',0')} h"


def percent(value: float) -> str:
    return f"{int(value * 100 + 0.5)} %"


def _day(day: date) -> str:
    return f"{WEEKDAYS[day.weekday()]} {day:%d/%m}"


@dataclass(frozen=True)
class Report:
    """Lo que comparten el aviso y el resumen, con el mismo corte."""

    program: planificacion.Program
    limits: indicadores.Limits
    score: Callable[[Callable[[motor.Block], bool]], indicadores.Score]
    over: dict[motor.Cell, int]
    late: set[str]
    status: dict[str, str]
    """Estado de cada O.P.P. sin terminar."""


def _report(db: Session, now: datetime) -> Report:
    program = planificacion.load(db, now)
    p = program.plan
    values = nucleo.settings(db)
    limits = indicadores.Limits(values["spi_on_track"], values["spi_at_risk"])
    busy = {b.line for b in p.blocks}
    if values["compare_with"] == "original":
        # Como en el tablero: lo entregado que ya no tiene trabajo a la vista no cuenta (RN-12).
        reference = [b for b in planificacion.baseline(db, program) if program.lines[b.line].status != "entregado" or b.line in busy]
        slots = {b.id: b.slot for b in reference if b.slot}
    else:
        reference, slots = list(p.blocks), motor.timetable(p.blocks, p.people)
    minutes = {str(k): v.minutes or 0 for k, v in avance.progress(db).items()} if values["measure_with"] == "minutos" else None

    def score(wanted: Callable[[motor.Block], bool]) -> indicadores.Score:
        return indicadores.score(p, reference, slots, program.now, wanted, minutes)

    over = indicadores.overloads(p, program.now.day)
    pending = [code for code, line in program.lines.items() if line.status not in ("culminado", "entregado")]
    status = {
        code: indicadores.status(p, code, score(lambda b, code=code: b.line == code).spi, over, limits)  # type: ignore[misc]
        for code in pending
    }
    return Report(program, limits, score, over, motor.overdue(p, program.now), status)


@dataclass(frozen=True)
class Standing:
    """Cómo va Producción, con las mismas cuentas que el aviso y el resumen."""

    spi: float | None
    late: int
    """Actividades atrasadas."""
    at_risk: int
    """O.P.P. por atender."""
    open_lines: int


def standing(db: Session, now: datetime) -> Standing:
    report = _report(db, now)
    monday = nucleo.monday(now.date())
    week = report.score(lambda b: monday <= b.day < monday + timedelta(days=7))
    return Standing(week.spi, len(report.late), sum(len(codes) for _, codes in _urgent(report)), len(report.status))


def _urgent(report: Report) -> list[tuple[str, list[str]]]:
    groups = [(text, sorted(code for code, status in report.status.items() if status == text)) for text in URGENT]
    return [(text, codes) for text, codes in groups if codes]


def _overloads(db: Session, report: Report) -> list[str]:
    names = {a.code: a.name for a in nucleo.areas(db)}
    return [f"{names[area]}, {_day(day)}: faltan {hours(minutes)}." for (area, day), minutes in report.over.items()]


def risks(db: Session, now: datetime) -> tuple[str, str]:
    """Las O.P.P. que hay que atender hoy, cada una una vez y con todos sus motivos (RF-09, RF-10)."""
    report = _report(db, now)
    program, p = report.program, report.program.plan
    reasons = {r.id: r.name for r in planificacion.reasons(db)}
    line_of = {b.id: b.line for b in p.blocks}
    waits: dict[str, list[str]] = {}
    for w in planificacion.waits(db):
        if w.closed_at is None and (code := line_of.get(str(w.block_id))):
            detail = f" ({w.detail})" if w.detail else ""
            waits.setdefault(code, []).append(f"{reasons[w.reason_id]}{detail}, se espera para el {_day(w.expected_on)}.")

    groups = _urgent(report)
    count = sum(len(codes) for _, codes in groups)
    subject = f"{count} O.P.P. por atender, {_day(program.now.day)}" if count else f"Sin O.P.P. en riesgo, {_day(program.now.day)}"
    text = [subject, f"Corte: {now:%d/%m/%Y a las %H:%M}."]
    for title, codes in groups:
        text += ["", title.upper()]
        for code in codes:
            line, ends = program.lines[code], indicadores.finish(p, code)
            text.append(f"{code}, pedido {line.order}{', prioridad alta' if line.high else ''}: {line.product}.")
            if ends:
                text.append(f"  Termina el {_day(ends)}; su fecha es el {_day(line.commercial)}.")
            text += [f"  En espera: {wait}" for wait in waits.get(code, [])]
            late = sum(b.line == code and b.id in report.late for b in p.blocks)
            if late:
                text.append(f"  {late} {'actividad atrasada' if late == 1 else 'actividades atrasadas'}.")
    if report.over:
        text += ["", "DÓNDE NO CABE EL TRABAJO", *_overloads(db, report)]
    if not count:
        text += ["", "Ninguna O.P.P. pendiente está en riesgo, atrasada ni en espera."]
    return subject, "\n".join(text)


def week(db: Session, now: datetime) -> tuple[str, str]:
    """Cómo fue la semana en curso, hasta el momento del corte (RF-16)."""
    report = _report(db, now)
    program, p = report.program, report.program.plan
    monday = nucleo.monday(program.now.day)
    sunday = monday + timedelta(days=6)
    in_week = lambda b: monday <= b.day <= sunday  # noqa: E731
    total = report.score(in_week)
    subject = f"Resumen de la semana del {monday:%d/%m} al {sunday:%d/%m/%Y}"
    text = [
        subject, f"Corte: {now:%d/%m/%Y a las %H:%M}.", "",
        f"Cumplimiento del plan: {_number(total.spi, 2)}, {indicadores.rate(total.spi, report.limits).lower()}."
        if total.spi is not None else "Cumplimiento del plan: sin datos, todavía no tocaba nada.",
        f"Trabajo hecho: {percent(total.done)}. Tocaba el {percent(total.due)} de {hours(total.total)}.",
        f"Actividades atrasadas: {len(report.late)}.",
    ]

    codes = {line.id: code for code, line in program.lines.items()}
    delivered = [(codes[i], n) for i, items in almacen.deliveries(db).items() for day, n in items if monday <= day <= sunday]
    lines = len({code for code, _ in delivered})
    text.append(f"Entregado a almacén: {sum(n for _, n in delivered)} unidades de {lines} O.P.P." if delivered else "Entregado a almacén: nada.")
    waits = planificacion.waits(db)
    closed = [w.lost_minutes or 0 for w in waits if w.closed_at and monday <= w.closed_at.astimezone(now.tzinfo).date() <= sunday]
    text.append(f"Esperas abiertas: {sum(w.closed_at is None for w in waits)}. Cerradas esta semana: {len(closed)}, con {hours(sum(closed))} de tiempo muerto.")

    text += ["", "CUMPLIMIENTO POR ÁREA"]
    for area in nucleo.areas(db):
        own = report.score(lambda b, code=area.code: b.area == code and in_week(b))  # type: ignore[misc]
        if own.spi is not None:
            text.append(f"{area.name}: {_number(own.spi, 2)}, {indicadores.rate(own.spi, report.limits).lower()}.")
    text += ["", "O.P.P. POR ATENDER"]
    text += [f"{title}: {', '.join(found)}." for title, found in _urgent(report)] or ["Ninguna."]
    text += ["", "DÓNDE NO CABE EL TRABAJO", *(_overloads(db, report) or ["Todo cabe en lo programado."])]
    return subject, "\n".join(text)


def write(db: Session, now: datetime, kind: str, day: date) -> tuple[str, str]:
    """Asunto y cuerpo de cada correo que se prepara solo."""
    if kind == "hoja":
        return sheet(db, now, day)
    return risks(db, now) if kind == "riesgos" else week(db, now)
