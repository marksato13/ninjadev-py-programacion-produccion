from collections.abc import Callable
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


def address(request: Request) -> str:
    """Desde dónde se llama. La pone el último proxy, que es el nuestro: las anteriores puede inventarlas quien llama."""
    forwarded = request.headers.get("x-forwarded-for", "").split(",")[-1].strip()
    return forwarded or (request.client.host if request.client else "")


def token(request: Request) -> str:
    return request.cookies.get(COOKIE, "")


Token = Annotated[str, Depends(token)]


def current_user(request: Request, db: Db, value: Token) -> cuentas.Account:
    account = cuentas.account_of(db, value) if value else None
    if account is None:
        raise RuleError(401, "Tu sesión terminó. Vuelve a entrar.")
    # Aquí y no en cada ruta: una ruta nueva también queda cerrada.
    if account.setup_pending and request.scope["path"].split("/")[1] != "session":
        raise RuleError(403, "Tu cargo pide la verificación en dos pasos. Recarga la página para activarla.")
    return account


User = Annotated[cuentas.Account, Depends(current_user)]


def allow(*permissions: str, says: str = "Tu cargo no tiene permiso para esto.") -> Callable[[cuentas.Account], cuentas.Account]:
    """Deja pasar a quien tenga alguno de esos permisos."""
    def check(user: User) -> cuentas.Account:
        if not user.can(*permissions):
            raise RuleError(403, says)
        return user

    return check


Planner = Annotated[cuentas.Account, Depends(allow("produccion.editar"))]
Viewer = Annotated[cuentas.Account, Depends(allow("produccion.ver"))]
Supervisor = Annotated[cuentas.Account, Depends(allow("produccion.aprobar", says="Esto lo decide supervisión."))]
Administrator = Annotated[cuentas.Account, Depends(allow("cuentas.editar", says="Las cuentas las lleva quien administra el sistema."))]


def writer(request: Request, db: Db, user: User, value: Token) -> Session:
    """Para cambiar algo: con sesión y de uno en uno."""
    nucleo.lock(db)
    # Mientras esperaba su turno pudieron darle de baja o cambiarle el cargo: eso cierra la sesión.
    current_user(request, db, value)
    return db


def reader(db: Db, user: User) -> Session:
    """Para leer el programa entero: varias consultas, todas del mismo momento."""
    nucleo.lock(db, shared=True)
    return db


Reader = Annotated[Session, Depends(reader)]
Writer = Annotated[Session, Depends(writer)]
