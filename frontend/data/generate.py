"""Genera sample-week.json con el motor real y datos inventados.

Desde la raíz del repositorio: python frontend/data/generate.py
Personas, rutas, minutos y horario son de muestra: siguen abiertas las
preguntas 2, 3, 4, 5, 15 y 16 de docs/02-preguntas.md.
"""

import json
import sys
from datetime import date, time, timedelta
from pathlib import Path

ROOT = Path(__file__).resolve().parents[2]
sys.path.insert(0, str(ROOT / "backend"))

from app.motor.programacion import Activity, Order, ScheduleRequest, schedule_production  # noqa: E402

MONDAY = date(2027, 1, 4)
DAYS = [MONDAY + timedelta(days=n) for n in range(6)]
MORNING, AFTERNOON = (time(8), time(13)), (time(14), time(18))
WORK_PERIODS = {
    **{day: (MORNING, AFTERNOON) for day in range(4)},
    4: (MORNING, (time(14), time(17))),
    5: ((time(8), time(12)),),
}
PEOPLE_BY_AREA = {
    "Concreto": 3,
    "Carpintería metálica": 3,
    "Carpintería de madera": 2,
    "Fibra de vidrio": 2,
    "Pintura": 2,
    "Impresión": 1,
    "Ensamble": 3,
    "Generales": 2,
}
# Código: producto, cantidad, día de entrega (0 = lunes), prioridad y actividades.
# Actividad: área, nombre, tipo, minutos totales de una persona, personas.
ORDERS = {
    "OPP-901": ("Baranda metálica", 12, 3, "urgent", [
        ("Carpintería metálica", "Corte de tubo", "unit", 720, 2),
        ("Carpintería metálica", "Soldadura", "unit", 960, 2),
        ("Pintura", "Base y acabado", "unit", 1200, 2),
        ("Generales", "Embalaje", "unit", 240, 2),
    ]),
    "OPP-902": ("Banca de concreto", 20, 5, "normal", [
        ("Concreto", "Armado de moldes", "unit", 900, 3),
        ("Concreto", "Vaciado", "unit", 2700, 3),
        ("Concreto", "Desmolde y resane", "unit", 1200, 2),
    ]),
    "OPP-903": ("Letrero de madera", 8, 4, "normal", [
        ("Impresión", "Impresión de láminas", "batch", 180, 1),
        ("Carpintería de madera", "Corte y lijado", "unit", 960, 2),
        ("Ensamble", "Montaje del letrero", "unit", 600, 2),
        ("Generales", "Embalaje", "unit", 180, 1),
    ]),
    "OPP-904": ("Macetero de fibra", 15, 4, "normal", [
        ("Fibra de vidrio", "Laminado", "unit", 1800, 2),
        ("Fibra de vidrio", "Lijado", "unit", 720, 2),
        ("Pintura", "Acabado", "unit", 960, 2),
        ("Generales", "Embalaje", "unit", 240, 1),
    ]),
    "OPP-905": ("Estante metálico", 10, 5, "normal", [
        ("Carpintería metálica", "Corte y perforación", "unit", 1080, 3),
        ("Pintura", "Pintura en polvo", "unit", 1080, 2),
        ("Ensamble", "Armado de estantes", "unit", 540, 3),
    ]),
    "OPP-906": ("Panel informativo", 6, 2, "normal", [
        ("Impresión", "Impresión de paneles", "batch", 300, 1),
        ("Ensamble", "Pegado en panel", "unit", 480, 2),
        ("Generales", "Embalaje", "unit", 120, 1),
    ]),
}


def main() -> None:
    orders, activities, details = {}, {}, []
    for code, (product, quantity, due, priority, steps) in ORDERS.items():
        orders[code] = Order(DAYS[due], priority)
        previous: tuple[str, ...] = ()
        for number, (area, name, kind, minutes, people) in enumerate(steps, 1):
            key = f"{code}-{number}"
            activities[key] = Activity(code, area, kind, minutes, people, previous)
            details.append({"id": key, "order": code, "area": area, "name": name, "people": people})
            previous = (key,)

    day_minutes = {
        day: sum((b.hour - a.hour) * 60 for a, b in WORK_PERIODS[day.weekday()]) for day in DAYS
    }
    schedule = schedule_production(ScheduleRequest(
        start=DAYS[0], end=DAYS[-1], work_periods=WORK_PERIODS, holidays=frozenset(),
        people_by_area=PEOPLE_BY_AREA, overtime={}, minutes_per_person={area: day_minutes for area in PEOPLE_BY_AREA},
        orders=orders, activities=activities, same_day_start=False,
    ))

    output = {
        "note": "Datos inventados. Los genera generate.py con el motor de backend/app/motor.",
        "today": DAYS[1].isoformat(),
        "days": [{"date": day.isoformat(), "minutesPerPerson": day_minutes[day]} for day in DAYS],
        "areas": [{"name": area, "people": people} for area, people in PEOPLE_BY_AREA.items()],
        "orders": [
            {"code": code, "product": product, "quantity": quantity,
             "due": DAYS[due].isoformat(), "urgent": priority == "urgent"}
            for code, (product, quantity, due, priority, _) in ORDERS.items()
        ],
        "activities": details,
        "assignments": [
            {"activity": a.activity, "date": a.day.isoformat(), "minutes": a.minutes}
            for a in schedule.allocation
        ],
        "warnings": [
            {"code": w.code, "activity": w.activity, "minutes": w.minutes} for w in schedule.warnings
        ],
    }
    target = Path(__file__).with_name("sample-week.json")
    target.write_text(json.dumps(output, ensure_ascii=False, indent=2) + "\n", encoding="utf-8", newline="\n")


if __name__ == "__main__":
    main()
