"""Lo que se recibe. Los límites cortan entradas absurdas antes de llegar a la base."""

from datetime import date
from typing import Annotated, Literal

from pydantic import BaseModel, ConfigDict, Field, StringConstraints

Text = Annotated[str, StringConstraints(strip_whitespace=True, min_length=1, max_length=200)]
Optional = Annotated[str, StringConstraints(strip_whitespace=True, max_length=200)]
Code = Annotated[str, StringConstraints(strip_whitespace=True, min_length=1, max_length=40)]
Clock = Annotated[int, Field(ge=0, lt=24 * 60)]


class Input(BaseModel):
    model_config = ConfigDict(extra="forbid")


class SignIn(Input):
    user: Annotated[str, StringConstraints(max_length=80)]
    password: Annotated[str, StringConstraints(max_length=200)]


class UserOut(BaseModel):
    user: str
    name: str
    role: Literal["supervision", "planificacion"]


class SessionOut(BaseModel):
    token: str
    seconds: int
    user: UserOut


class LineIn(Input):
    code: Code
    product: Text
    quantity: Annotated[int, Field(gt=0, lt=1_000_000)]
    family: Code


class ActivityIn(Input):
    row: Annotated[int, Field(ge=1)]
    line: Optional
    quantity: Annotated[int, Field(ge=0)]
    area: Optional
    name: Text
    minutes: Annotated[int, Field(gt=0, lt=100_000)]
    """De una persona: por unidad o por el lote entero (RN-01)."""
    kind: Literal["por_unidad", "por_lote"]


class BreakdownIn(Input):
    lines: Annotated[list[LineIn], Field(min_length=1, max_length=100)]
    activities: Annotated[list[ActivityIn], Field(max_length=1000)]


class OrderIn(BreakdownIn):
    number: Code
    quote: Optional = ""
    customer: Optional = ""
    priority: Literal["normal", "alta"] = "normal"
    commercial: date
    planned: date | None = None


class RescheduleIn(Input):
    line: Code
    day: date
    clock: Clock
    overtime_per_person: Annotated[int, Field(ge=0, le=8 * 60)]


class ConfirmIn(RescheduleIn):
    mode: Literal["primero", "extra", "fecha"]
    reason: Text
    version: int
    """Versión del programa que se estaba mirando."""


class PeopleIn(Input):
    people: Annotated[int, Field(ge=0, le=500)]


class MinutesIn(Input):
    minutes: Annotated[int, Field(ge=0, le=24 * 60)]


class StaffIn(PeopleIn):
    valid_from: date


class ProgressIn(Input):
    """Lo que no se manda se queda como está: así no se pisa lo que otra persona acaba de guardar."""

    pct: Annotated[int, Field(ge=0, le=100)] | None = None
    minutes: Annotated[float, Field(ge=0, lt=100_000)] | None = None
    """Vacío conserva los minutos anteriores (RF-19)."""
    reason: int | None = None
    """Mandarlo vacío cierra la espera."""


class WaitIn(Input):
    block: int
    reason: int
    detail: Optional = ""
    expected: date


class DeliveryIn(Input):
    quantity: Annotated[int, Field(gt=0)]
    delivered: Annotated[int, Field(ge=0)] | None = None
    """Lo ya entregado según quien registra. Si no coincide se rechaza: evita anotar dos veces la misma entrega."""
