from typing import Annotated

from fastapi import Depends, Request
from sqlalchemy.orm import Session

from app.db import get_db
from app.errors import RuleError
from app.modules.cuentas import service as cuentas
from app.modules.nucleo import service as nucleo

COOKIE = "sesion"

# Con alcance de función la transacción se cierra antes de responder: un 200 siempre está guardado.
Db = Annotated[Session, Depends(get_db, scope="function")]


def token(request: Request) -> str:
    return request.cookies.get(COOKIE, "")


Token = Annotated[str, Depends(token)]


def current_user(db: Db, value: Token) -> cuentas.Account:
    account = cuentas.account_of(db, value) if value else None
    if account is None:
        raise RuleError(401, "Tu sesión terminó. Vuelve a entrar.")
    return account


User = Annotated[cuentas.Account, Depends(current_user)]


def supervision(user: User) -> cuentas.Account:
    if user.role != "supervision":
        raise RuleError(403, "Esto lo decide supervisión.")
    return user


Supervisor = Annotated[cuentas.Account, Depends(supervision)]


def writer(db: Db, user: User, value: Token) -> Session:
    """Para cambiar algo: con sesión y de uno en uno."""
    nucleo.lock(db)
    # Mientras esperaba su turno pudieron darle de baja o cambiarle el cargo: eso cierra la sesión.
    current_user(db, value)
    return db


def reader(db: Db, user: User) -> Session:
    """Para leer el programa entero: varias consultas, todas del mismo momento."""
    nucleo.lock(db, shared=True)
    return db


Reader = Annotated[Session, Depends(reader)]
Writer = Annotated[Session, Depends(writer)]
