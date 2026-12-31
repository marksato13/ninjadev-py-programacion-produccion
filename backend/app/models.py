"""Todos los modelos juntos, para Alembic y para que las claves foráneas entre módulos se resuelvan."""

from app.db import Base
from app.modules.almacen import models as almacen
from app.modules.avance import models as avance
from app.modules.calidad import models as calidad
from app.modules.compras import models as compras
from app.modules.correo import models as correo
from app.modules.cuentas import models as cuentas
from app.modules.despacho import models as despacho
from app.modules.mantenimiento import models as mantenimiento
from app.modules.nucleo import models as nucleo
from app.modules.pedidos import models as pedidos
from app.modules.planificacion import models as planificacion
from app.modules.ventas import models as ventas
from app.modules.web import models as web

__all__ = ["Base", "almacen", "avance", "calidad", "compras", "correo", "cuentas", "despacho", "mantenimiento", "nucleo", "pedidos", "planificacion", "ventas", "web"]
metadata = Base.metadata
