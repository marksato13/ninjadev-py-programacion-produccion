"""Cuántas unidades de una O.P.P. están terminadas según el avance anotado (RN-08, RF-14)."""

from collections import defaultdict
from collections.abc import Hashable, Iterable
from dataclasses import dataclass
from fractions import Fraction


@dataclass(frozen=True)
class Work:
    """Una actividad con lo anotado en cada trozo."""

    kind: Hashable
    """Qué actividad es: dos lotes de la misma cuentan juntos."""
    units: int
    """Unidades que cubre."""
    blocks: tuple[tuple[int, int], ...]
    """Minutos y porcentaje de cada trozo."""


def finished(quantity: int, work: Iterable[Work]) -> int:
    """Unidades que ya pasaron por todas sus actividades: manda la más atrasada, y una a medias no cuenta.

    Provisional (pregunta 28): supone que el 50 % de una actividad son la mitad de sus unidades.
    Sin actividades no hay nada que lo demuestre, así que no hay ninguna terminada.
    """
    left: dict[Hashable, Fraction] = defaultdict(Fraction)
    for w in work:
        minutes = sum(m for m, _ in w.blocks)
        done = Fraction(sum(m * pct for m, pct in w.blocks), 100 * minutes) if minutes else Fraction(0)
        left[w.kind] += w.units * (1 - done)
    return max(0, int(quantity - max(left.values()))) if left and max(left.values()) <= quantity else 0
