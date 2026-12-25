"""Cumplimiento, sobrecargas y estado de cada O.P.P. (RF-09, RF-16). Las mismas cuentas que `frontend/lib/plan.ts`."""

from collections import defaultdict
from collections.abc import Callable, Iterable, Mapping
from dataclasses import dataclass
from datetime import date

from .plan import Block, Cell, Moment, Plan, Slot


@dataclass(frozen=True)
class Score:
    total: float
    planned: float
    earned: float

    @property
    def spi(self) -> float | None:
        """Hecho entre lo que tocaba. Nada si todavía no tocaba nada."""
        return self.earned / self.planned if self.planned else None

    @property
    def done(self) -> float:
        return self.earned / self.total if self.total else 0

    @property
    def due(self) -> float:
        return self.planned / self.total if self.total else 0


@dataclass(frozen=True)
class Limits:
    """Desde qué cumplimiento se va en plazo y desde cuál en riesgo. Son ajustes, no reglas fijas."""

    on_track: float
    at_risk: float


def planned_share(slot: Slot, day: date, at: Moment, worked: int) -> float:
    """Parte que debía estar hecha. `worked` son los minutos de turno ya pasados del día de corte."""
    if day != at.day:
        return 1 if day < at.day else 0
    if worked >= slot.end:
        return 1
    return 0 if worked <= slot.start else (worked - slot.start) / (slot.end - slot.start)


def score(
    plan: Plan, reference: Iterable[Block], slots: Mapping[str, Slot], at: Moment, wanted: Callable[[Block], bool],
    minutes: Mapping[str, float] | None = None,
) -> Score:
    """Compara lo hecho con el plan de referencia, el original o el vigente (pregunta 19).

    Con `minutes` cuenta los minutos reales de reloj; sin ellos, el avance anotado (pregunta 22).
    """
    worked = next((d.worked_until(at.clock) for d in plan.days if d.day == at.day), 0)
    chosen = [b for b in reference if wanted(b)]

    def earned(b: Block) -> float:
        if minutes is None:
            return b.minutes * plan.progress.get(b.id, 0) / 100
        return min(b.minutes, minutes.get(b.id, 0) * (1 if b.per_batch else max(1, b.people)))

    return Score(
        total=sum(b.minutes for b in chosen),
        planned=sum(b.minutes * planned_share(slots[b.id], b.day, at, worked) for b in chosen),
        earned=sum(earned(b) for b in plan.blocks if wanted(b)),
    )


def overloads(plan: Plan, since: date) -> dict[Cell, int]:
    """Minutos de una persona que no caben en cada área y día, ya contadas las horas extra (RN-09)."""
    load: dict[Cell, int] = defaultdict(int)
    for b in plan.blocks:
        if b.day >= since:
            load[b.area, b.day] += b.minutes
    days = {d.day: d for d in plan.days}
    over = {(a, d): n - plan.capacity(a, days[d]) - plan.overtime.get((a, d), 0) for (a, d), n in load.items()}
    return {cell: n for cell, n in sorted(over.items(), key=lambda x: (x[0][1], x[0][0])) if n > 0}


def rate(spi: float | None, limits: Limits) -> str:
    if spi is None:
        return "Sin iniciar"
    return "En plazo" if spi >= limits.on_track else "En riesgo" if spi >= limits.at_risk else "Atrasado"


def finish(plan: Plan, line: str) -> date | None:
    return max((b.day for b in plan.blocks if b.line == line), default=None)


def status(plan: Plan, line: str, spi: float | None, over: Mapping[Cell, int], limits: Limits) -> str:
    """Lo primero que hay que atender de una O.P.P. sin terminar."""
    own = [b for b in plan.blocks if b.line == line]
    ends = finish(plan, line)
    if ends and ends > plan.lines[line].commercial:
        return "No llega a su fecha"
    if any(b.id in plan.waiting for b in own):
        return "En espera"
    if any((b.area, b.day) in over for b in own):
        return "No cabe"
    return rate(spi, limits)
