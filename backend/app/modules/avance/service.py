from dataclasses import dataclass
from decimal import Decimal

from sqlalchemy import select
from sqlalchemy.orm import Session

from .models import Progress


@dataclass(frozen=True)
class Done:
    pct: int
    minutes: float | None


def progress(db: Session) -> dict[int, Done]:
    return {
        p.block_id: Done(p.pct, None if p.actual_minutes is None else float(p.actual_minutes))
        for p in db.scalars(select(Progress))
    }


def save(db: Session, block_id: int, pct: int, minutes: float | None = None) -> None:
    """Sin minutos se conserva el valor anterior (RF-19)."""
    row = db.scalar(select(Progress).where(Progress.block_id == block_id))
    if row is None:
        row = Progress(block_id=block_id)
        db.add(row)
    row.pct = pct
    if minutes is not None:
        row.actual_minutes = Decimal(str(minutes))
