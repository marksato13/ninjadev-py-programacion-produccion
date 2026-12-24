"""La foto del programa que usan las pruebas del frontend: sale de aquí para que las dos partes hablen de lo mismo."""

import json
import os
from pathlib import Path

from .conftest import TOMORROW, ok

FILE = Path(__file__).parents[3] / "frontend" / "lib" / "plan.fixture.json"


def test_la_foto_del_frontend_es_la_del_servidor(sup):
    plan = ok(sup.get("/plan"))
    ask = {"line": "OPP-0208", "day": TOMORROW, "clock": 480, "overtime_per_person": 150}
    simulations = ok(sup.post("/reschedule/preview", json=ask))
    # Lo único que cambia de una ejecución a otra.
    plan["version"] = simulations["version"] = 1
    for i, entry in enumerate(plan["log"]):
        entry |= {"id": i + 1, "at": "2026-12-01T15:40:00-05:00"}
    photo = {"plan": plan, "simulations": simulations}
    if os.environ.get("ESCRIBIR_FOTO"):
        FILE.write_text(json.dumps(photo, ensure_ascii=False, separators=(",", ":")) + "\n", encoding="utf-8", newline="\n")
    assert json.loads(FILE.read_text(encoding="utf-8")) == photo, "Regenera con: ESCRIBIR_FOTO=1 python -m pytest tests/api/test_foto.py"
