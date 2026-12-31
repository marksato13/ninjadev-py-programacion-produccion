"""Lo que comparten las rutas de todas las áreas."""

from typing import Annotated

from fastapi import Path
from sqlalchemy.orm import Session

from app import clock
from app.modules.cuentas.service import Account
from app.modules.nucleo import service as nucleo
from app.modules.tablero import schemas as out
from app.modules.tablero import service as tablero

Id = Annotated[int, Path(ge=1, lt=2**31)]

LOG_READERS = {
    "produccion": "produccion.ver", "ventas": "ventas.ver", "almacen": "almacen.ver", "compras": "compras.ver", "calidad": "calidad.ver",
    "instalaciones": "instalaciones.ver", "mantenimiento": "mantenimiento.ver", "web": "web.editar", "cuentas": "cuentas.editar",
}
"""Qué permiso deja leer los cambios de cada área."""


def visible_areas(user: Account) -> list[str]:
    return [area for area, permission in LOG_READERS.items() if user.can(permission)]


def done(db: Session, user: Account, change: nucleo.Change) -> out.ChangeOut:
    """Con el programa ya actualizado si el cambio es de producción y la persona puede verlo."""
    db.flush()
    db.expire_all()
    show = change.area == nucleo.PRODUCTION and user.can("produccion.ver")
    return out.ChangeOut(change=change.id, plan=tablero.plan(db, clock.now()) if show else None)
