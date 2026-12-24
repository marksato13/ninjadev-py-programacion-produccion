"""Datos del programa y horario dentro del día. Funciones puras: sin base, red ni reloj."""

from collections import defaultdict
from collections.abc import Iterable, Mapping
from dataclasses import dataclass, field
from datetime import date

Cell = tuple[str, date]
"""Área y día."""


@dataclass(frozen=True)
class Moment:
    day: date
    clock: int
    """Minutos desde la medianoche."""


@dataclass(frozen=True)
class WorkDay:
    """Un día con sus tramos de trabajo, en minutos desde la medianoche. Sin tramos no se trabaja (RN-09)."""

    day: date
    periods: tuple[tuple[int, int], ...]

    @property
    def minutes(self) -> int:
        return sum(end - start for start, end in self.periods)

    def worked_until(self, clock: int) -> int:
        return sum(min(max(clock, start), end) - start for start, end in self.periods)


@dataclass(frozen=True)
class Slot:
    """Minutos de turno, no de reloj: 0 es la apertura."""

    start: int
    end: int


@dataclass(frozen=True)
class Block:
    """Trozo de una actividad puesto en un día."""

    id: str
    activity: str
    line: str
    area: str
    day: date
    minutes: int
    """Minutos de una persona (RN-01)."""
    people: int
    seq: int
    per_batch: bool = False
    slot: Slot | None = None
    """Horario ya vivido: no se recalcula."""


@dataclass(frozen=True)
class Line:
    """Una O.P.P."""

    commercial: date
    high: bool = False
    delivered: bool = False
    """Entregada entera: ya no le queda trabajo, aunque el avance no se anotara."""


@dataclass(frozen=True)
class Plan:
    days: tuple[WorkDay, ...]
    blocks: tuple[Block, ...]
    lines: Mapping[str, Line]
    people: Mapping[Cell, int]
    """Personas presentes por área y día (RN-10)."""
    overtime: Mapping[Cell, int] = field(default_factory=dict)
    """Minutos-persona extra aprobados. No suben la capacidad normal."""
    progress: Mapping[str, int] = field(default_factory=dict)
    waiting: frozenset[str] = frozenset()

    def capacity(self, area: str, day: WorkDay) -> int:
        return self.people.get((area, day.day), 0) * day.minutes


def duration(block: Block) -> int | None:
    """Minutos de reloj, redondeados hacia arriba una sola vez. Nada si no hay nadie (RN-01, RF-06)."""
    if block.people < 1:
        return None
    return block.minutes if block.per_batch else -(-block.minutes // block.people)


def timetable(blocks: Iterable[Block], people: Mapping[Cell, int]) -> dict[str, Slot]:
    """Inicio y fin de cada bloque: en cada área se toma a quien queda libre antes."""
    cells: dict[Cell, list[Block]] = defaultdict(list)
    for block in blocks:
        cells[block.area, block.day].append(block)
    slots: dict[str, Slot] = {}
    for cell, group in cells.items():
        free = [0] * max(1, people.get(cell, 0), *(b.people for b in group))
        for block in group:
            if block.slot:
                slots[block.id] = block.slot
                continue
            free.sort()
            needed = max(1, block.people)
            start = free[needed - 1]
            time = duration(block)
            end = start + (block.minutes if time is None else time)
            free[:needed] = [end] * needed
            slots[block.id] = Slot(start, end)
    return slots


def is_due(slot: Slot, day: date, at: Moment, worked: int) -> bool:
    """Debía estar terminado en ese momento. `worked` son los minutos de turno ya pasados del día."""
    return day < at.day or (day == at.day and worked >= slot.end)


def overdue(plan: Plan, at: Moment) -> set[str]:
    """Bloques que debían haber terminado y no están al 100 % (RF-09)."""
    slots = timetable(plan.blocks, plan.people)
    worked = next((d.worked_until(at.clock) for d in plan.days if d.day == at.day), 0)
    return {
        b.id for b in plan.blocks
        if plan.progress.get(b.id, 0) < 100 and not plan.lines[b.line].delivered and is_due(slots[b.id], b.day, at, worked)
    }


def worked_between(days: Iterable[WorkDay], start: Moment, end: Moment) -> int:
    """Minutos de turno entre dos momentos: el tiempo muerto de una espera (RN-04)."""
    total = 0
    for day in days:
        if start.day <= day.day <= end.day:
            first = day.worked_until(start.clock) if day.day == start.day else 0
            last = day.worked_until(end.clock) if day.day == end.day else day.minutes
            total += max(0, last - first)
    return total
