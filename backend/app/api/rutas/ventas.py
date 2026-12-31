"""Ventas."""

from datetime import datetime
from typing import Annotated, Literal

from fastapi import APIRouter, Depends
from pydantic import BaseModel, ConfigDict, Field

from app.modules.cuentas.service import Account
from app.modules.tablero import schemas as out
from app.modules.ventas import service as ventas

from ..comun import Id, done
from ..deps import Db, Writer, allow
from ..schemas import Input, Line

router = APIRouter(prefix="/sales", tags=["ventas"])
Reads = Annotated[Account, Depends(allow("ventas.ver"))]
Sells = Annotated[Account, Depends(allow("ventas.editar"))]


class RequestOut(BaseModel):
    model_config = ConfigDict(from_attributes=True)
    id: int
    received_at: datetime
    name: str
    company: str
    email: str
    phone: str
    product: str
    message: str
    status: Literal["nueva", "en_curso", "cotizada", "descartada"]
    reason: str


class StatusIn(Input):
    status: Literal["nueva", "en_curso", "descartada"]
    reason: Annotated[Line, Field(max_length=300)] = ""


@router.get("/requests")
def requests(db: Db, user: Reads) -> list[RequestOut]:
    return [RequestOut.model_validate(r) for r in ventas.requests(db)]


@router.put("/requests/{request}/status")
def set_status(request: Id, data: StatusIn, db: Writer, user: Sells) -> out.ChangeOut:
    return done(db, user, ventas.set_status(db, user, request, data.status, data.reason))
