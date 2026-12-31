"""Gerencia: los indicadores de todas las áreas."""

from dataclasses import asdict
from datetime import date
from typing import Annotated

from fastapi import APIRouter, Depends, Query
from pydantic import BaseModel

from app import clock
from app.modules.cuentas.service import Account
from app.modules.gerencia import service as gerencia

from ..deps import Db, allow

router = APIRouter(prefix="/management", tags=["gerencia"])


class SalesOut(BaseModel):
    requests_new: int
    quotes_waiting: int
    quotes_amount: float
    won: int
    lost: int


class StandingOut(BaseModel):
    spi: float | None
    late: int
    at_risk: int
    open_lines: int


class SupplyOut(BaseModel):
    missing: int
    requests_pending: int
    orders_open: int
    orders_amount: float
    orders_late: int


class ChecksOut(BaseModel):
    reviewed: int
    passed: int
    issues_open: int


class ShippingCountOut(BaseModel):
    open: int
    late: int
    delivered: int
    on_time: int
    installations_open: int


class MachineCountOut(BaseModel):
    total: int
    stopped: int
    overdue: int


class JourneyOut(BaseModel):
    order: str
    customer: str
    commercial: date
    units: int
    approved: int
    stored: int
    delivered: int
    late: bool


class SummaryOut(BaseModel):
    sales: SalesOut
    production: StandingOut
    supply: SupplyOut
    quality: ChecksOut
    shipping: ShippingCountOut
    maintenance: MachineCountOut
    orders: list[JourneyOut]


@router.get("/summary")
def summary(db: Db, user: Annotated[Account, Depends(allow("gerencia.ver"))], days: Annotated[int, Query(ge=1, le=366)] = 30) -> SummaryOut:
    return SummaryOut.model_validate(asdict(gerencia.summary(db, clock.now(), days)))
