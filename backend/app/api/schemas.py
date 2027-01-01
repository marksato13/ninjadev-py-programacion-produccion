"""Lo que se recibe. Los límites cortan entradas absurdas antes de llegar a la base."""

from datetime import date
from typing import Annotated, Literal

from pydantic import BaseModel, ConfigDict, Field, StringConstraints

from app.modules.correo.service import MAX_DAYS, MIN_DAYS

Text = Annotated[str, StringConstraints(strip_whitespace=True, min_length=1, max_length=200)]
Optional = Annotated[str, StringConstraints(strip_whitespace=True, max_length=200)]
Code = Annotated[str, StringConstraints(strip_whitespace=True, min_length=1, max_length=40)]
Line = Annotated[str, StringConstraints(strip_whitespace=True)]
"""Sin límite propio: lo pone cada campo."""
Email = Annotated[Line, Field(max_length=200, pattern=r"^$|^[^\s@]+@[^\s@]+\.[^\s@]+$")]
Phone = Annotated[Line, Field(max_length=30, pattern=r"^[0-9+() -]*$")]
Clock = Annotated[int, Field(ge=0, lt=24 * 60)]


class Input(BaseModel):
    model_config = ConfigDict(extra="forbid")


class SignIn(Input):
    user: Annotated[str, StringConstraints(max_length=80)]
    password: Annotated[str, StringConstraints(max_length=200)]
    code: Annotated[str, StringConstraints(max_length=40)] = ""
    """Solo si la cuenta tiene verificación en dos pasos. Sin él se responde 428."""


Role = Annotated[str, StringConstraints(min_length=1, max_length=40)]
Password = Annotated[str, StringConstraints(max_length=200)]


class PasswordIn(Input):
    current: Password
    new: Password


class ConfirmPasswordIn(Input):
    current: Password


class CodeIn(Input):
    code: Annotated[str, StringConstraints(max_length=40)]


class NewPasswordIn(Input):
    token: Annotated[str, StringConstraints(max_length=200)]
    new: Password


class SecondFactorOut(BaseModel):
    on: bool
    codes_left: int


class SecondFactorStartOut(BaseModel):
    secret: str
    uri: str


class RecoveryCodesOut(BaseModel):
    codes: list[str]
    """Solo se enseñan aquí: la base guarda su resumen."""


class PasswordLinkOut(BaseModel):
    token: str
    minutes: int


class UserEditIn(Input):
    name: Annotated[str, StringConstraints(strip_whitespace=True, min_length=1, max_length=80)]
    role: Role
    active: bool = True
    password: Password | None = None
    """Vacía conserva la que tiene."""


class UserNewIn(Input):
    user: Annotated[str, StringConstraints(strip_whitespace=True, to_lower=True, max_length=40)]
    name: Annotated[str, StringConstraints(strip_whitespace=True, min_length=1, max_length=80)]
    role: Role
    password: Password


class PermissionsIn(Input):
    permissions: Annotated[set[Role], Field(max_length=60)]
    second_factor: bool | None = None
    """Si el cargo pide la verificación en dos pasos. Sin él, se queda como está."""


class HolidayIn(Input):
    day: date
    name: Annotated[str, StringConstraints(strip_whitespace=True, min_length=1, max_length=80)]


class TypeIn(Input):
    code: Annotated[str, StringConstraints(strip_whitespace=True, max_length=40)] = ""
    name: Text


class TypeNewIn(TypeIn):
    area: Code


class UserOut(BaseModel):
    user: str
    name: str
    role: str
    role_name: str
    permissions: list[str]
    setup_pending: bool
    """Su cargo pide la verificación en dos pasos y todavía no la activó: no puede hacer otra cosa."""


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
    mail: Annotated[int, Field(ge=1, lt=2**31)] | None = None
    """Correo del que salió el borrador, si vino de uno."""


class SenderIn(Input):
    address: Annotated[str, StringConstraints(strip_whitespace=True, min_length=1, max_length=200)]


class KeepIn(Input):
    days: Annotated[int, Field(ge=MIN_DAYS, le=MAX_DAYS)]


class MailIn(Input):
    discarded: bool


class PrepareIn(Input):
    kind: Literal["hoja", "riesgos", "semana"]


class LineEditIn(Input):
    """Lo que no se manda se queda como está."""

    code: Code
    product: Text | None = None
    commercial: date | None = None
    planned: date | None = None


class OrderEditIn(Input):
    """La cantidad y el desglose no se corrigen aquí: de ellos sale el programa."""

    quote: Optional | None = None
    customer: Optional | None = None
    priority: Literal["normal", "alta"] | None = None
    lines: Annotated[list[LineEditIn], Field(max_length=100)] = []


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


class ReasonIn(Input):
    reason: Text


class DeliveryIn(Input):
    quantity: Annotated[int, Field(gt=0)]
    delivered: Annotated[int, Field(ge=0)] | None = None
    """Lo ya entregado según quien registra. Si no coincide se rechaza: evita anotar dos veces la misma entrega."""
    reason: Optional = ""
    """Por qué se entrega más de lo que respalda el avance. Solo lo puede autorizar supervisión."""
