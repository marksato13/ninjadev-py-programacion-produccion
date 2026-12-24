"""La hora de la planta. El motor nunca la consulta: la recibe como argumento."""

import os
from datetime import datetime
from zoneinfo import ZoneInfo

PLANT = ZoneInfo("America/Lima")


def now() -> datetime:
    """`APP_NOW` fija la hora en pruebas y demostraciones; no se define en producción."""
    fixed = os.environ.get("APP_NOW")
    return datetime.fromisoformat(fixed).replace(tzinfo=PLANT) if fixed else datetime.now(PLANT)
