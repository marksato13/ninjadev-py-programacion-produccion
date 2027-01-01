"""Lo que ven las pantallas. De aquí sale el contrato OpenAPI."""

from datetime import date, datetime
from typing import Literal

from pydantic import BaseModel

from app.modules.correo.lector import Draft

Priority = Literal["normal", "alta"]
Status = Literal["pendiente", "en_proceso", "culminado", "entregado"]


class MomentOut(BaseModel):
    day: date
    clock: int


class VersionOut(BaseModel):
    version: int
    pulse: int
    """Sube con lo que guarde cualquier área; `version`, solo con lo de producción."""
    demo: bool
    now: MomentOut


class DayOut(BaseModel):
    day: date
    week: int
    """0 es la semana actual; las anteriores son negativas."""
    periods: list[tuple[int, int]]


class AreaOut(BaseModel):
    code: str
    name: str
    people: int
    """Plantilla de hoy."""


class FamilyOut(BaseModel):
    code: str
    name: str
    route: list[str]


class ReasonOut(BaseModel):
    id: int
    name: str
    needs_detail: bool


class SettingsOut(BaseModel):
    overtime_per_person: int
    compare_with: Literal["original", "vigente"]
    measure_with: Literal["avance", "minutos"]
    spi_on_track: float
    spi_at_risk: float


class OrderOut(BaseModel):
    number: str
    quote: str
    customer: str
    priority: Priority


class DeliveryOut(BaseModel):
    day: date
    quantity: int


class LineOut(BaseModel):
    code: str
    order: str
    product: str
    quantity: int
    family: str
    status: Status
    commercial: date
    planned: date
    deliveries: list[DeliveryOut]
    finished: int
    """Unidades terminadas según el avance anotado: hasta ahí se entrega sin autorización."""


class SlotOut(BaseModel):
    start: int
    end: int


class BlockOut(BaseModel):
    id: str
    activity: str
    line: str
    area: str
    day: date
    name: str
    lot: str
    units: int | None
    minutes: int
    people: int
    seq: int
    per_batch: bool
    slot: SlotOut


class ProgressOut(BaseModel):
    block: str
    pct: int
    minutes: float | None


class WaitOut(BaseModel):
    id: int
    block: str
    reason: int
    detail: str
    opened: date
    expected: date
    closed: date | None
    lost_minutes: int | None


class CellOut(BaseModel):
    area: str
    day: date
    value: int


class LogOut(BaseModel):
    id: int
    at: datetime
    who: str
    summary: str
    reason: str


class PlanOut(BaseModel):
    version: int
    now: MomentOut
    demo: bool
    resettable: bool
    """Si desde aquí se puede restaurar el ejemplo. En el servidor publicado, no."""
    days: list[DayOut]
    areas: list[AreaOut]
    families: list[FamilyOut]
    reasons: list[ReasonOut]
    settings: SettingsOut
    orders: list[OrderOut]
    lines: list[LineOut]
    blocks: list[BlockOut]
    baseline: list[BlockOut]
    progress: list[ProgressOut]
    waits: list[WaitOut]
    staff: list[CellOut]
    present: list[CellOut]
    overtime: list[CellOut]
    log: list[LogOut]


class ChangeOut(BaseModel):
    change: int
    plan: PlanOut | None
    """El programa ya actualizado, si el cambio es de producción y quien lo hizo puede verlo."""


class PieceOut(BaseModel):
    day: date
    minutes: int


class MoveOut(BaseModel):
    block: str
    pieces: list[PieceOut]
    overdue: bool


class FinishOut(BaseModel):
    line: str
    before: date
    after: date
    late: bool


class SimulationOut(BaseModel):
    blocks: list[BlockOut]
    overtime: list[CellOut]
    added_overtime: int
    moves: list[MoveOut]
    finishes: list[FinishOut]
    unplaced: int
    pending: int
    kept: int


class SimulationsOut(BaseModel):
    version: int
    primero: SimulationOut
    extra: SimulationOut
    fecha: SimulationOut


class ChangeRowOut(LogOut):
    area: str
    kind: str


class PermissionOut(BaseModel):
    code: str
    area: str
    label: str


class RoleOut(BaseModel):
    code: str
    name: str
    permissions: list[str]
    second_factor: bool


class RolesOut(BaseModel):
    roles: list[RoleOut]
    permissions: list[PermissionOut]


class HistoryOut(BaseModel):
    changes: list[ChangeRowOut]
    more: bool
    """Quedan más antiguos."""


class HolidayOut(BaseModel):
    id: int
    day: date
    name: str
    activities: int
    """Actividades que siguen programadas ese día y hay que reprogramar."""


class TypeOut(BaseModel):
    id: int
    code: str
    area: str
    name: str
    uses: int


class AccountOut(BaseModel):
    id: int
    user: str
    name: str
    role: str
    active: bool
    second_factor: bool


class FitOut(BaseModel):
    blocks: list[BlockOut]
    unplaced: int


class InboundOut(BaseModel):
    id: int
    received: datetime
    sender: str
    subject: str
    body: str
    problems: list[str]
    read_with: Literal["tabla", "ia", "nada"]
    status: Literal["pendiente", "registrado", "descartado"]
    order: str | None
    draft: Draft | None


class OutboundOut(BaseModel):
    id: int
    kind: Literal["hoja", "riesgos", "semana"]
    day: date
    prepared: datetime
    subject: str
    body: str


class SenderOut(BaseModel):
    id: int
    address: str


class MailboxOut(BaseModel):
    state: Literal["apagado", "incompleto", "conectado", "falla"]
    """Apagado: el servidor no tiene los datos de acceso. Incompleto: faltan los remitentes o el plazo."""
    read: datetime | None
    problem: str
    days: int
    """Días que se guarda un correo. 0 es sin decidir: pregunta 25."""
    senders: list[SenderOut]


class MailsOut(BaseModel):
    inbound: list[InboundOut]
    outbound: list[OutboundOut]
    sheet_at: int
    """Minutos del día desde los que se preparan la hoja, el aviso y el resumen. Provisionales: pregunta 25."""
    risks_at: int
    week_at: int
