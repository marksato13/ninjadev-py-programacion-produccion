"""Colocar pedidos nuevos y reprogramar lo pendiente. Funciones puras: sin base, red ni reloj."""

from collections import defaultdict
from collections.abc import Callable, Iterable
from dataclasses import dataclass, replace
from datetime import date
from fractions import Fraction
from itertools import count
from typing import Literal

from .plan import Block, Cell, Moment, Plan, WorkDay, overdue, timetable

Mode = Literal["primero", "extra", "fecha"]
"""primero: el urgente va delante y los demás ceden sitio (RN-05).
extra: igual, pero con horas extra para que los demás no se corran.
fecha: nadie cede sitio; lo que no cabe pasa a los días siguientes.
"""


@dataclass(frozen=True)
class Request:
    line: str
    start: Moment
    """Desde cuándo cambia el programa. Lo anterior no se toca (RN-13)."""
    mode: Mode
    overtime_per_person: int
    """Tope de minutos extra por persona y día. Si se programan antes está abierto (pregunta 5)."""
    min_piece: int
    """Por debajo de estos minutos no se parte una actividad."""


@dataclass(frozen=True)
class Piece:
    day: date
    minutes: int


@dataclass(frozen=True)
class Move:
    block: Block
    pieces: tuple[Piece, ...]
    overdue: bool


@dataclass(frozen=True)
class Finish:
    line: str
    before: date
    after: date
    late: bool


@dataclass(frozen=True)
class Simulation:
    blocks: tuple[Block, ...]
    overtime: dict[Cell, int]
    progress: dict[str, int]
    """Avance de lo que cambió de tamaño: lo hecho sigue contando lo mismo (RN-13)."""
    added_overtime: int
    moves: tuple[Move, ...]
    finishes: tuple[Finish, ...]
    unplaced: int
    """Minutos que no entran en los días programables. Con algo aquí no se puede confirmar."""
    pending: int
    kept: int


@dataclass(frozen=True)
class _Item:
    block: Block
    minutes: int
    first: int
    overdue: bool


class _Board:
    """Minutos-persona libres por área y día desde un momento."""

    def __init__(self, plan: Plan, start: Moment, fixed: Iterable[Block], areas: set[str]) -> None:
        self.plan = plan
        self.used: dict[Cell, int] = defaultdict(int)
        for block in fixed:
            if block.day >= start.day:
                self.used[block.area, block.day] += block.minutes
        first = next(d for d in plan.days if d.day == start.day)
        elapsed = first.worked_until(start.clock)
        if elapsed:
            # Lo que ya pasó del primer día cuenta como ocupado, salvo lo que ya cubre lo fijo.
            for area in areas:
                gone = -(-plan.capacity(area, first) * elapsed // first.minutes)
                self.used[area, first.day] = max(self.used[area, first.day], gone)

    def free(self, area: str, day: WorkDay) -> int:
        return max(0, self.plan.capacity(area, day) - self.used[area, day.day])


def _fill(
    item: _Item, first: int, board: _Board, min_piece: int,
    room: Callable[[int, int], int | Fraction], on_take: Callable[[int, int, int], None],
) -> tuple[tuple[Piece, ...], int]:
    pieces: list[Piece] = []
    left = item.minutes
    days = board.plan.days
    for index in range(first, len(days)):
        if not left:
            break
        day = days[index]
        free = board.free(item.block.area, day)
        minutes = min(int(room(index, free)), left)
        # Un lote que cabe en un turno no se parte: si este día es corto, espera a uno que alcance.
        whole_only = item.block.per_batch and left <= max(d.minutes for d in days[index:])
        if minutes <= 0 or (minutes < left and (whole_only or minutes < min_piece)):
            continue
        pieces.append(Piece(day.day, minutes))
        board.used[item.block.area, day.day] += minutes
        on_take(index, minutes, min(minutes, free))
        left -= minutes
    return tuple(pieces), left


def _lanes(block: Block) -> int:
    return 1 if block.per_batch else max(1, block.people)


def _finish(blocks: Iterable[Block]) -> dict[str, date]:
    last: dict[str, date] = {}
    for block in blocks:
        last[block.line] = max(block.day, last.get(block.line, block.day))
    return last


def reschedule(plan: Plan, request: Request, now: Moment) -> Simulation:
    """Reparte lo pendiente desde una fecha y hora (RF-05, RN-05, RN-11, RN-13).

    Un bloque conserva su identificador; los trozos nuevos llevan `n1`, `n2`…
    """
    if request.line not in plan.lines:
        raise ValueError(f"No existe la O.P.P. {request.line!r}")
    position = {d.day: i for i, d in enumerate(plan.days)}
    if request.start.day not in position:
        raise ValueError("La fecha de inicio está fuera de los días programables")
    first = position[request.start.day]
    start_day = plan.days[first]
    elapsed = start_day.worked_until(request.start.clock)
    late = overdue(plan, now)
    slots = timetable(plan.blocks, plan.people)
    new_id = (f"n{n}" for n in count(1))

    def lived(block: Block) -> Block:
        return replace(block, slot=slots[block.id]) if block.day <= now.day else block

    fixed: list[Block] = []
    items: list[_Item] = []
    held = {b.line for b in plan.blocks if b.id in plan.waiting}
    # Un feriado puesto después deja trabajo en un día sin turno: siempre se puede mover.
    closed = {d.day for d in plan.days if not d.minutes and d.day > now.day}
    for block in plan.blocks:
        past = block.day < request.start.day
        movable = block.id in late or block.day in closed
        pct = plan.progress.get(block.id, 0)
        if pct == 100 or block.id in plan.waiting or plan.lines[block.line].delivered or (past and not movable):
            fixed.append(lived(block))
            continue
        done = block.minutes * pct // 100
        if block.day == request.start.day and start_day.minutes:
            done = max(done, block.minutes * elapsed // start_day.minutes)
        if done:
            fixed.append(lived(replace(block, minutes=done)))
        if done < block.minutes:
            items.append(_Item(block, block.minutes - done, max(position.get(block.day, first), first), past and block.id in late))

    board = _Board(plan, request.start, fixed, {b.area for b in plan.blocks})
    overtime = dict(plan.overtime)
    added = 0
    extra_used: dict[Cell, int] = defaultdict(int)
    ends: dict[str, int] = {}
    spent: dict[int, Fraction] = defaultdict(Fraction)
    placed: dict[str, tuple[Piece, ...]] = {}
    unplaced = 0

    def extra_room(area: str, index: int) -> int:
        day = plan.days[index]
        limit = plan.overtime.get((area, day.day), 0)
        if request.mode == "extra" and day.minutes:
            limit = max(limit, plan.people.get((area, day.day), 0) * request.overtime_per_person)
        return max(0, limit - extra_used[area, day.day])

    def place(item: _Item) -> None:
        nonlocal added, unplaced
        block = item.block
        mine = block.line == request.line
        previous = [b for b in plan.blocks if b.line == block.line and b.seq < block.seq]
        advance = mine and request.mode != "fecha" and block.line not in held
        if advance:
            begin = max([first, *(ends.get(b.id, position.get(b.day, first)) for b in previous)])
        else:
            pushed = [ends[b.id] for b in previous if b.id in ends and ends[b.id] > position.get(b.day, first)]
            begin = max([item.first, *pushed])

        def room(index: int, free: int) -> int | Fraction:
            if advance and index < item.first:
                # Al adelantar, los pasos de un producto van uno tras otro y tienen que caber en el turno (RN-03).
                return min(free, (plan.days[index].minutes - spent[index]) * _lanes(block))
            return free + extra_room(block.area, index)

        def on_take(index: int, minutes: int, normal: int) -> None:
            nonlocal added
            cell = (block.area, plan.days[index].day)
            if minutes > normal:
                extra_used[cell] += minutes - normal
                if extra_used[cell] > overtime.get(cell, 0):
                    added += extra_used[cell] - overtime.get(cell, 0)
                    overtime[cell] = extra_used[cell]
            if mine:
                spent[index] += Fraction(minutes, _lanes(block))

        pieces, left = _fill(item, begin, board, request.min_piece, room, on_take)
        unplaced += left
        placed[block.id] = pieces
        ends[block.id] = position[pieces[-1].day] if pieces else len(plan.days) - 1

    own = sorted((i for i in items if i.block.line == request.line), key=lambda i: i.block.seq)
    # RN-11: detrás de la O.P.P. elegida, la prioridad alta va antes.
    others = sorted(
        (i for i in items if i.block.line != request.line),
        key=lambda i: (not plan.lines[i.block.line].high, i.first, i.block.seq),
    )
    queue = [*others, *own] if request.mode == "fecha" else [*own, *others]
    for item in queue:
        place(item)

    blocks = list(fixed)
    progress: dict[str, int] = {}
    moves: list[Move] = []
    for item in queue:
        block, pieces = item.block, placed[item.block.id]
        untouched = item.minutes == block.minutes
        for n, piece in enumerate(pieces):
            keeps_id = untouched and n == 0
            blocks.append(replace(
                block, id=block.id if keeps_id else next(new_id), day=piece.day, minutes=piece.minutes, slot=None,
            ))
        if len(pieces) != 1 or pieces[0].day != block.day:
            moves.append(Move(block, pieces, item.overdue))

    original = {b.id: b for b in plan.blocks}
    for block in blocks:
        before = original.get(block.id)
        pct = plan.progress.get(block.id, 0)
        if before and pct and before.minutes != block.minutes:
            progress[block.id] = min(100, round(Fraction(before.minutes * pct, block.minutes)))

    before_end, after_end = _finish(plan.blocks), _finish(blocks)
    finishes = tuple(
        Finish(line, before_end[line], after_end[line], after_end[line] > plan.lines[line].commercial)
        for line in plan.lines
        if line in before_end and line in after_end
        and (before_end[line] != after_end[line] or line == request.line)
    )
    return Simulation(
        blocks=tuple(sorted(blocks, key=lambda b: b.day)), overtime=overtime, progress=progress,
        added_overtime=added, moves=tuple(moves), finishes=finishes, unplaced=unplaced,
        pending=sum(i.minutes for i in items), kept=len(fixed),
    )


def fit_new(plan: Plan, blocks: Iterable[Block], start: Moment, min_piece: int) -> tuple[tuple[Block, ...], int]:
    """Coloca actividades de un pedido nuevo en los huecos libres, sin mover a nadie (RF-04, RN-11).

    Devuelve los bloques colocados y los minutos que no entraron.
    """
    new = sorted(blocks, key=lambda b: b.seq)
    position = {d.day: i for i, d in enumerate(plan.days)}
    first = position[start.day]
    board = _Board(plan, start, plan.blocks, {b.area for b in new})
    ends: dict[str, int] = {}
    spent: dict[tuple[str, int], Fraction] = defaultdict(Fraction)
    result: list[Block] = []
    unplaced = 0
    for block in new:
        lanes = _lanes(block)

        def room(index: int, free: int, block: Block = block, lanes: int = lanes) -> int | Fraction:
            return min(free, (plan.days[index].minutes - spent[block.line, index]) * lanes)

        def on_take(index: int, minutes: int, normal: int, block: Block = block, lanes: int = lanes) -> None:
            spent[block.line, index] += Fraction(minutes, lanes)

        pieces, left = _fill(
            _Item(block, block.minutes, first, False), max(first, ends.get(block.line, first)),
            board, min_piece, room, on_take,
        )
        unplaced += left
        if pieces:
            ends[block.line] = position[pieces[-1].day]
        result.extend(
            replace(block, id=block.id if n == 0 else f"{block.id}.{n + 1}", day=p.day, minutes=p.minutes)
            for n, p in enumerate(pieces)
        )
    return tuple(result), unplaced
