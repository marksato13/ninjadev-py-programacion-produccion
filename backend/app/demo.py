"""Datos de ejemplo. Todo es inventado: pedidos, productos, cantidades, tiempos y personas."""

from datetime import date, datetime, timedelta
from decimal import Decimal
from fractions import Fraction
from typing import Any

from sqlalchemy import select, text
from sqlalchemy.orm import Session

from app.demo_web import ARTICLES, PRODUCTS
from app.errors import RuleError
from app.modules.almacen import service as almacen
from app.modules.almacen.models import Material, Reservation, StockMove
from app.modules.compras.models import PurchaseLine, PurchaseOrder, PurchaseRequest, Receipt, Supplier
from app.modules.avance import service as avance
from app.modules.calidad.models import CheckItem, Inspection, InspectionResult, Nonconformity
from app.modules.despacho.models import Crew, Dispatch, DispatchLine, Installation
from app.modules.mantenimiento.models import Machine, MaintenanceOrder
from app.modules.nucleo import service as nucleo
from app.modules.nucleo.models import AreaStaffing, Setting
from app.modules.pedidos import service as pedidos
from app.modules.planificacion import service as planificacion
from app.modules.planificacion.models import Block, Wait
from app.modules.ventas.models import Contact, Customer, Quote, QuoteLine, SalesRequest
from app.modules.web import service as web
from app.modules.web.models import WebArticle, WebProduct
from app.motor import plan as motor

PEOPLE = {"con": 4, "met": 3, "mad": 2, "fib": 2, "pin": 2, "imp": 1, "ens": 3, "gen": 2}
ORDERS = ["PV-0407", "PV-0409", "PV-0410", "PV-0411", "PV-0412", "PV-0413", "PV-0414"]
HIGH = "PV-0412"
BUYERS = {"PV-0407": "Constructora Ejemplo", "PV-0409": "Municipalidad de Ejemplo", "PV-0412": "Minera Ficticia del Sur", "PV-0413": "Constructora Ejemplo"}
# O.P.P., pedido, producto, cantidad, familia, fecha comercial y planeada en días desde el lunes, ya entregadas.
LINES = [
    ("OPP-0198", "PV-0407", "Hito de concreto", 100, "concreto", 2, 1, 60),
    ("OPP-0201", "PV-0409", "Señal en fibra 60 × 60 cm", 40, "fibra", 2, 2, 20),
    ("OPP-0202", "PV-0409", "Señal en fibra Ø 60 cm", 25, "fibra", 4, 3, 0),
    ("OPP-0203", "PV-0409", "Poste metálico 3 m", 12, "poste", 4, 4, 0),
    ("OPP-0204", "PV-0410", "Señal en ACP 120 × 80 cm", 6, "acp", 4, 4, 0),
    ("OPP-0205", "PV-0410", "Señal grande con estructura", 2, "grande", 7, 5, 0),
    ("OPP-0206", "PV-0411", "Hito de concreto", 80, "concreto", 8, 7, 0),
    ("OPP-0207", "PV-0411", "Delineador de concreto", 50, "concreto", 8, 8, 0),
    ("OPP-0208", "PV-0412", "Poste metálico 2,5 m", 20, "poste", 3, 3, 0),
    ("OPP-0209", "PV-0413", "Señal en fibra 75 × 75 cm", 30, "fibra", 9, 4, 0),
    ("OPP-0210", "PV-0413", "Poste metálico 3 m", 8, "poste", 8, 4, 0),
    ("OPP-0211", "PV-0413", "Señal en ACP 240 × 120 cm", 4, "acp", 11, 10, 0),
    ("OPP-0212", "PV-0413", "Poste doble 3,5 m", 6, "poste", 7, 5, 0),
    ("OPP-0213", "PV-0414", "Poste metálico 2,5 m", 30, "poste", 11, 9, 0),
]
# Área, día laborable desde el lunes, O.P.P., actividad, horas de una persona, personas y detalles.
ROWS: list[tuple[Any, ...]] = [
    ("con", 0, "0206", "Vaciado, primer lote", 10, 2, {"units": 30}),
    ("con", 0, "0207", "Encofrado y armado", 12, 2),
    ("con", 0, "0206", "Habilitado de fierro", 8, 1),
    ("con", 1, "0206", "Vaciado, segundo lote", 10, 2, {"units": 30}),
    ("con", 1, "0207", "Vaciado, primer lote", 9, 2, {"units": 25}),
    ("con", 1, "0206", "Desmoldado", 4, 1, {"lot": "lote 1", "units": 30}),
    ("con", 1, "0206", "Pulido", 7, 1, {"lot": "lote 1", "units": 30}),
    ("con", 2, "0206", "Vaciado, tercer lote", 7, 2, {"units": 20}),
    ("con", 2, "0207", "Vaciado, segundo lote", 9, 2, {"units": 25}),
    ("con", 2, "0206", "Desmoldado", 4, 1, {"lot": "lote 2", "units": 30}),
    ("con", 2, "0207", "Desmoldado", 3, 1, {"lot": "lote 1", "units": 25}),
    ("con", 2, "0206", "Pulido", 7, 1, {"lot": "lote 2", "units": 30}),
    ("con", 3, "0206", "Base blanca", 10, 2, {"units": 50}),
    ("con", 3, "0207", "Pulido", 8, 1),
    ("con", 3, "0207", "Desmoldado", 3, 1, {"lot": "lote 2", "units": 25}),
    ("con", 3, "0206", "Desmoldado y pulido", 8, 1, {"lot": "lote 3", "units": 20}),
    ("con", 4, "0206", "Rotulado", 12, 2),
    ("con", 4, "0207", "Pintado", 10, 2),
    ("con", 5, "0206", "Base blanca, último lote", 6, 2, {"units": 30}),
    ("met", 0, "0208", "Corte y soldadura de base", 12, 2),
    ("met", 0, "0203", "Corte y perforado", 4, 1),
    ("met", 0, "0205", "Corte de la estructura", 5, 1),
    ("met", 0, "0212", "Corte de tubo", 3, 1),
    ("met", 0, "0210", "Corte de tubo", 3, 1),
    ("met", 1, "0208", "Limpieza y desengrase", 4, 1),
    ("met", 1, "0205", "Armado de la estructura", 8, 2),
    ("met", 1, "0203", "Soldadura de base", 5, 1),
    ("met", 1, "0210", "Soldadura de base", 3, 1),
    ("met", 1, "0212", "Soldadura de brazo", 4, 1),
    ("met", 2, "0205", "Soldadura de anclajes", 9, 2),
    ("met", 2, "0203", "Limpieza y desengrase", 3, 1),
    ("met", 2, "0212", "Limpieza y desengrase", 2, 1),
    ("met", 2, "0213", "Corte y perforado", 8, 2),
    ("met", 3, "0205", "Prueba de montaje", 5, 1),
    ("met", 3, "0210", "Limpieza y desengrase", 2, 1),
    ("met", 3, "0213", "Soldadura de base", 12, 2),
    ("met", 4, "0213", "Limpieza y desengrase", 4, 1),
    ("mad", 1, "0204", "Habilitado del bastidor", 4, 1),
    ("mad", 2, "0204", "Armado del bastidor", 6, 2),
    ("mad", 3, "0211", "Habilitado del bastidor", 5, 1),
    ("fib", 0, "0205", "Laminado de piezas", 6, 2),
    ("fib", 0, "0209", "Corte de planchas", 4, 1),
    ("fib", 1, "0209", "Lijado y perforado", 6, 1),
    ("fib", 1, "0205", "Desmoldado de piezas", 3, 1),
    ("fib", 2, "0209", "Preparación de superficie", 4, 1),
    ("fib", 3, "0205", "Forrado de la estructura", 10, 2),
    ("fib", 4, "0205", "Masillado y acabado", 6, 2),
    ("pin", 1, "0208", "Anticorrosivo", 8, 2),
    ("pin", 2, "0203", "Lijado", 5, 1),
    ("pin", 2, "0208", "Lijado entre capas", 4, 1),
    ("pin", 2, "0203", "Anticorrosivo", 3, 1),
    ("pin", 3, "0208", "Base y franjas", 14, 2),
    ("pin", 3, "0203", "Base y franjas", 9, 2),
    ("pin", 3, "0208", "Acabado y retoque", 4, 1),
    ("pin", 3, "0212", "Anticorrosivo", 2, 1),
    ("pin", 4, "0212", "Base y franjas", 5, 1),
    ("pin", 4, "0210", "Anticorrosivo y pintura", 3, 1, {"wait": "Falta de material"}),
    ("imp", 0, "0201", "Impresión", 0.8, 1, {"per_batch": True, "units": 20}),
    ("imp", 0, "0202", "Impresión", 0.6, 1, {"per_batch": True}),
    ("imp", 0, "0204", "Impresión a dos caras", 1.5, 1),
    ("imp", 0, "0202", "Laminado", 2, 1),
    ("imp", 1, "0209", "Impresión y laminado", 3.3, 1),
    ("imp", 1, "0201", "Laminado", 2, 1, {"units": 20}),
    ("imp", 1, "0211", "Prueba de color", 2, 1, {"wait": "Espera de O.P. o información"}),
    ("imp", 2, "0205", "Corte de vinilo", 4, 1),
    ("imp", 2, "0212", "Impresión de vinilo", 1.5, 1),
    ("imp", 3, "0205", "Corte de leyenda", 6, 1),
    ("imp", 4, "0205", "Laminado", 2, 1),
    ("ens", 0, "0202", "Pegado y perfilado", 6, 2),
    ("ens", 0, "0201", "Corte y pegado de lámina", 6, 2, {"units": 20}),
    ("ens", 0, "0204", "Corte de panel", 1, 1),
    ("ens", 1, "0202", "Remachado", 4, 1),
    ("ens", 1, "0209", "Pegado y perfilado", 8, 2),
    ("ens", 1, "0204", "Pegado de vinilo", 4, 2),
    ("ens", 1, "0201", "Remachado", 3, 1, {"units": 20}),
    ("ens", 2, "0209", "Remachado", 5, 1),
    ("ens", 2, "0202", "Control de calidad", 2, 1),
    ("ens", 3, "0204", "Montaje en el bastidor", 5, 2),
    ("ens", 3, "0209", "Control de calidad", 2, 1),
    ("ens", 4, "0205", "Montaje del panel", 8, 3),
    ("ens", 5, "0205", "Control final", 3, 2),
    ("gen", 1, "0198", "Embalaje, última entrega", 4, 2, {"units": 40}),
    ("gen", 2, "0201", "Embalaje", 1.5, 1, {"units": 20}),
    ("gen", 3, "0202", "Embalaje", 2.5, 1),
    ("gen", 3, "0208", "Embalaje", 2, 1),
    ("gen", 4, "0209", "Embalaje", 2, 1),
    ("gen", 4, "0203", "Embalaje", 1.5, 1),
    ("gen", 4, "0204", "Embalaje", 1, 1),
    ("gen", 5, "0205", "Embalaje", 2, 2),
    ("gen", 5, "0212", "Embalaje", 1, 1),
    # Semana siguiente.
    ("pin", 6, "0213", "Anticorrosivo", 8, 2),
    ("pin", 7, "0213", "Base y franjas", 16, 2),
    ("gen", 7, "0206", "Embalaje", 6, 2),
    ("gen", 7, "0207", "Embalaje", 4, 2),
    ("gen", 8, "0213", "Embalaje", 3, 1),
    ("ens", 8, "0211", "Montaje en el bastidor", 6, 2),
    ("gen", 9, "0211", "Embalaje", 1, 1),
    ("gen", 6, "0210", "Embalaje", 1, 1),
]
# Actividades que van por detrás de lo planificado.
BEHIND = {
    ("0202", "Pegado y perfilado"): 75,
    ("0205", "Laminado de piezas"): 50,
    ("0208", "Corte y soldadura de base"): 75,
    ("0208", "Limpieza y desengrase"): 50,
    ("0205", "Armado de la estructura"): 25,
    ("0211", "Prueba de color"): 0,
}
WAITS = {"Falta de material": ("Falta esmalte negro", 3), "Espera de O.P. o información": ("Falta el arte aprobado", 2)}
CLEARED = (
    "deliveries, progress, waits, reschedules, baseline_blocks, blocks, activities, activity_types, order_lines, "
    "customer_orders, attendance, overtime, area_staffing, holidays, change_rows, changes, "
    "inbound_mails, outbound_mails, mail_senders, mailbox_checks, web_products, web_articles, sales_requests, "
    "customers, contacts, quotes, quote_lines, "
    "materials, stock_moves, reservations, suppliers, purchase_orders, purchase_lines, receipts, purchase_requests, "
    "check_items, inspections, inspection_results, nonconformities, crews, dispatches, dispatch_lines, installations, "
    "machines, maintenance_orders"
)


def _step(route: tuple[str, ...], area: str) -> int:
    """Un área fuera de la ruta de la familia va al principio del día."""
    return route.index(area) if area in route else -1


def enabled(db: Session) -> bool:
    """La marca la pone `seed`: una base que empezó vacía nunca la tiene."""
    return bool(nucleo.settings(db).get("demo"))


def resettable(db: Session) -> bool:
    """Restaurar vacía tablas enteras, también el registro: la cuenta con la que trabaja la API publicada no puede."""
    return enabled(db) and can_clear(db)


def can_clear(db: Session) -> bool:
    return bool(db.scalar(text("SELECT has_table_privilege('changes', 'TRUNCATE')")))


def seed(db: Session, now: datetime, *, discard: bool = False) -> nucleo.Change:
    """Deja la base con el ejemplo, colocado en la semana de `now`.

    Se niega si hay pedidos que no son de ejemplo, o plantilla o cambios en una base que no nació del ejemplo. `discard` los descarta, y solo en una base que nació del ejemplo.
    """
    if {o.number for o in pedidos.orders(db)} - set(ORDERS) and not (discard and enabled(db)):
        raise RuleError(409, "La base tiene pedidos que no son de ejemplo. No se tocó nada.")
    if not enabled(db) and (nucleo.pulse(db) or db.scalar(select(AreaStaffing.id).limit(1))):
        raise RuleError(409, "La base ya tiene datos propios. El ejemplo solo entra en una base vacía. No se tocó nada.")
    if not can_clear(db):
        raise RuleError(409, "Los datos de ejemplo solo se cargan con la cuenta de administración de la base. No se tocó nada.")
    last = nucleo.pulse(db)
    db.execute(text(f"TRUNCATE {CLEARED} RESTART IDENTITY"))
    # La versión sigue creciendo: quien tenga la pantalla abierta se entera del cambio.
    db.execute(text("SELECT setval('changes_id_seq', :last)"), {"last": last + 1})
    db.expire_all()
    change = nucleo.record(db, None, "ejemplo", "Datos de ejemplo.")
    nucleo.set_value(db, "mail_days", 0)
    if not enabled(db):
        db.add(Setting(key="demo", value=True, question=None, description="Esta base solo tiene datos inventados."))

    monday = nucleo.monday(now.date())
    at = nucleo.moment(now)
    days = [d.day for d in nucleo.calendar(db, monday, monday + timedelta(days=20)) if d.minutes]
    areas = {a.code: a for a in nucleo.areas(db)}
    families = {f.code: f for f in nucleo.families(db)}
    for code, people in PEOPLE.items():
        db.add(AreaStaffing(area_id=areas[code].id, people=people, valid_from=monday - timedelta(days=364)))

    line_ids: dict[str, int] = {}
    for number in ORDERS:
        own = [l for l in LINES if l[1] == number]
        commercial, planned = max(l[5] for l in own), max(l[6] for l in own)
        ids = pedidos.register(
            db, number=number, quote="", customer=BUYERS.get(number, ""), priority="alta" if number == HIGH else "normal",
            commercial=monday + timedelta(days=commercial), planned=monday + timedelta(days=planned),
            new_lines=[pedidos.NewLine(l[0], l[2], l[3], families[l[4]].id) for l in own],
        )
        line_ids |= ids
        for l in own:
            pedidos.set_dates(db, ids[l[0]], monday + timedelta(days=l[5]), monday + timedelta(days=l[6]))

    quantity = {l[0]: l[3] for l in LINES}
    route = {l[0]: families[l[4]].route for l in LINES}
    seq: dict[int, int] = {}
    for code in line_ids:
        own_rows = [i for i, row in enumerate(ROWS) if f"OPP-{row[2]}" == code]
        own_rows.sort(key=lambda i: (ROWS[i][1], _step(route[code], ROWS[i][0])))
        seq |= {i: n for n, i in enumerate(own_rows)}

    placed: list[Block] = []
    position: dict[tuple[str, int], int] = {}
    for i, (area, day, short, name, hours, people, *rest) in enumerate(ROWS):
        extra = rest[0] if rest else {}
        code = f"OPP-{short}"
        total, per_batch = round(hours * 60), extra.get("per_batch", False)
        units = extra.get("units")
        activity = planificacion.add_activity(
            db, line_id=line_ids[code], area_id=areas[area].id, name=name, position=seq[i], per_batch=per_batch,
            minutes=Decimal(total) if per_batch else Decimal(total) / (units or quantity[code]),
            units=units, lot=extra.get("lot", ""),
        )
        block = Block(activity_id=activity, day=days[day], minutes=total, people=people, position=position.get((area, day), 0))
        position[area, day] = block.position + 1
        db.add(block)
        db.flush()
        placed.append(block)

    program = planificacion.load(db, now)
    slots = motor.timetable(program.plan.blocks, program.plan.people)
    planificacion.save_baseline(db, program.plan.blocks, slots)
    worked = {d.day: d.worked_until(at.clock) for d in program.plan.days}
    for block, row in zip(placed, ROWS, strict=True):
        slot = slots[str(block.id)]
        if block.day < at.day:
            share = Fraction(1)
        elif block.day > at.day or worked[at.day] <= slot.start:
            share = Fraction(0)
        else:
            share = min(Fraction(1), Fraction(worked[at.day] - slot.start, slot.end - slot.start))
        if share:
            pct = BEHIND.get((row[2], row[3]), round(share * 20) * 5)
            avance.save(db, block.id, pct, block.minutes if pct == 100 else None)
        if len(row) > 6 and "wait" in row[6]:
            detail, until = WAITS[row[6]["wait"]]
            reason = next(r.id for r in planificacion.reasons(db) if r.name == row[6]["wait"])
            opened = min(now, datetime.combine(block.day, now.time(), now.tzinfo))
            db.add(Wait(block_id=block.id, reason_id=reason, detail=detail, opened_at=opened, expected_on=max(days[until], at.day)))
    for l in LINES:
        if l[7]:
            almacen.add(db, line_ids[l[0]], l[7], monday)
        planificacion.refresh_status(db, line_ids[l[0]])
    _seed_web(db, now)
    _seed_sales(db, now.date())
    _seed_stock(db, now)
    _seed_quality(db, now)
    _seed_shipping(db, now.date())
    _seed_machines(db, now)
    nucleo.check_rules(db)
    return change


REQUESTS = [
    # Horas atrás, nombre, empresa, correo, teléfono, producto, mensaje y estado.
    (3, "Lucía Paredes", "Constructora Ejemplo", "lucia@ejemplo.test", "", "Señales para obras", "Necesitamos 12 señales de obra con caballete para un desvío de tres semanas. ¿Qué plazo manejan?", "nueva"),
    (22, "Bruno Salas", "Condominio Los Ficus (ejemplo)", "", "000 000 001", "Reductores de velocidad", "Queremos cuatro reductores para la vía interna, de 5 metros cada uno.", "nueva"),
    (50, "Elena Ríos", "Municipalidad de Ejemplo", "elena@ejemplo.test", "000 000 002", "Señales para calles", "Placas para 40 cruces, dos por cruce. Tenemos el arte del escudo.", "en_curso"),
]


def _seed_web(db: Session, now: datetime) -> None:
    categories = {c.code: c.id for c in web.categories(db)}
    for category, slug, name, drawing, summary, detail, uses in PRODUCTS:
        db.add(WebProduct(category_id=categories[category], slug=slug, name=name, drawing=drawing, summary=summary, detail=detail, uses=uses, published=True))
        db.flush()
    for slug, title, drawing, days, summary, text_ in ARTICLES:
        db.add(WebArticle(slug=slug, title=title, drawing=drawing, summary=summary, body=text_, published_on=now.date() - timedelta(days=days)))
    for hours, name, company, email, phone, product, message, status in REQUESTS:
        db.add(SalesRequest(received_at=now - timedelta(hours=hours), name=name, company=company, email=email, phone=phone, product=product, message=message, status=status))


CUSTOMERS = [
    # Nombre, dirección, contacto, cargo, correo y teléfono.
    ("Constructora Ejemplo", "Av. Inventada 100, Lima", "Lucía Paredes", "Residente de obra", "lucia@ejemplo.test", ""),
    ("Municipalidad de Ejemplo", "Plaza de Ejemplo s/n", "Elena Ríos", "Tránsito", "elena@ejemplo.test", "000 000 002"),
    ("Minera Ficticia del Sur", "Km 12, carretera inventada", "Óscar Peña", "Seguridad", "oscar@ejemplo.test", "000 000 003"),
]
QUOTES = [
    # Cliente, días desde que se hizo, vigencia, plazo, estado, motivo y líneas con precios inventados.
    (2, 20, 15, 12, "rechazada", "Aplazó la compra al próximo año", [("Señales para minería", 6, "480.00")]),
    (1, 6, 30, 10, "aceptada", "", [("Señales para calles", 80, "65.00"), ("Postes y estructuras", 40, "120.00")]),
    (0, 2, 15, 8, "enviada", "", [("Señales para obras", 12, "95.50")]),
    (2, 0, 15, None, "borrador", "", [("Señales de seguridad", 40, "18.00"), ("Señales para tuberías", 25, "12.40")]),
]


def _seed_sales(db: Session, today: date) -> None:
    rows = [Customer(name=name, address=address, contacts=[Contact(name=who, job=job, email=email, phone=phone)]) for name, address, who, job, email, phone in CUSTOMERS]
    db.add_all(rows)
    for i, (who, ago, valid, delivery, status, reason, lines) in enumerate(QUOTES, start=1):
        made = today - timedelta(days=ago)
        db.add(Quote(
            number=f"COT-{i:04d}", customer=rows[who], created_on=made, valid_until=made + timedelta(days=valid), delivery_days=delivery,
            tax_pct=Decimal(18), status=status, reason=reason,
            lines=[QuoteLine(position=n, product=product, quantity=quantity, unit_price=Decimal(price)) for n, (product, quantity, price) in enumerate(lines)],
        ))
        db.flush()


MATERIALS = [
    # Código, nombre, unidad, lugar, mínimo y existencia inicial. Todo inventado.
    ("ACE-01", "Plancha de acero galvanizado 1,2 mm", "plancha", "Estante A1", 10, 34),
    ("ACE-02", "Tubo redondo de 2 pulgadas", "tubo", "Patio 1", 20, 26),
    ("ACP-01", "Panel compuesto de aluminio", "plancha", "Estante A3", 6, 5),
    ("FIB-01", "Plancha de fibra de vidrio", "plancha", "Estante A2", 8, 22),
    ("LAM-01", "Lámina reflectiva blanca", "m", "Estante B1", 30, 48),
    ("LAM-02", "Lámina reflectiva amarilla", "m", "Estante B1", 20, 12),
    ("PIN-01", "Pintura anticorrosiva", "galón", "Cuarto de pintura", 4, 9),
    ("PIN-02", "Esmalte blanco", "galón", "Cuarto de pintura", 4, 3),
    ("CON-01", "Cemento", "bolsa", "Patio 2", 15, 40),
    ("FER-01", "Perno con tuerca de 3/8", "unidad", "Estante C1", 200, 540),
]
NEEDS = [
    # Material, O.P.P., cuánto necesita y cuánto ya se le entregó.
    ("FIB-01", "OPP-0209", 12, 0), ("LAM-01", "OPP-0201", 18, 18), ("LAM-01", "OPP-0209", 24, 0), ("ACP-01", "OPP-0211", 8, 0),
    ("ACE-02", "OPP-0213", 30, 0), ("ACE-02", "OPP-0208", 20, 20), ("FER-01", "OPP-0212", 48, 0), ("CON-01", "OPP-0206", 24, 16),
]
SUPPLIERS = [
    ("Aceros del Ejemplo", "Planchas, tubos y perfiles", "Hugo Lara", "ventas@aceros.test", "000 000 101"),
    ("Reflectivos Ficticios", "Láminas y tintas", "Nora Campos", "pedidos@reflectivos.test", "000 000 102"),
    ("Pinturas Inventadas", "Pinturas y solventes", "", "contacto@pinturas.test", ""),
]
PURCHASES = [
    # Proveedor, días desde que se emitió, días para llegar y líneas: material, cantidad, precio inventado y cuánto llegó.
    (0, 9, 5, [("ACE-01", 20, "95.00", 20)]),
    (0, 4, 7, [("ACE-02", 40, "38.50", 10)]),
    (1, 6, 4, [("LAM-02", 30, "21.90", 0)]),
]


def _seed_stock(db: Session, now: datetime) -> None:
    start = now - timedelta(days=20)
    lines = {l.code: l.id for l in pedidos.lines(db)}
    items = {code: Material(code=code, name=name, unit=unit, place=place, min_stock=low) for code, name, unit, place, low, _ in MATERIALS}
    db.add_all(items.values())
    db.flush()
    for code, *_, first in MATERIALS:
        db.add(StockMove(material_id=items[code].id, kind="conteo", quantity=first, at=start, who="Almacén", note="Conteo inicial"))
    sellers = [Supplier(name=name, supplies=supplies, contact=contact, email=email, phone=phone) for name, supplies, contact, email, phone in SUPPLIERS]
    db.add_all(sellers)
    db.flush()
    for i, (who, ago, wait, bought) in enumerate(PURCHASES, start=1):
        made = now.date() - timedelta(days=ago)
        order = PurchaseOrder(
            number=f"OC-{i:04d}", supplier_id=sellers[who].id, created_on=made, expected_on=made + timedelta(days=wait),
            status="recibida" if all(got == n for _, n, _, got in bought) else "emitida",
            lines=[PurchaseLine(material_id=items[code].id, quantity=n, unit_price=Decimal(price)) for code, n, price, _ in bought],
        )
        db.add(order)
        db.flush()
        for line, (code, _, _, got) in zip(order.lines, bought, strict=True):
            if got:
                day = min(made + timedelta(days=wait), now.date() - timedelta(days=1))
                line.receipts.append(Receipt(quantity=got, received_on=day))
                db.add(StockMove(material_id=items[code].id, kind="entrada", quantity=got, at=datetime.combine(day, now.time()), who="Almacén", note=order.number))
    db.flush()
    for code, line, quantity, issued in NEEDS:
        db.add(Reservation(material_id=items[code].id, line_id=lines[line], quantity=quantity, issued=issued))
        if issued:
            db.add(StockMove(material_id=items[code].id, kind="salida", quantity=-issued, line_id=lines[line], at=now - timedelta(days=1), who="Almacén"))
    db.add_all([
        PurchaseRequest(material_id=items["ACP-01"].id, quantity=10, needed_by=now.date() + timedelta(days=6), note="Para OPP-0211", who="Planificación", asked_at=now - timedelta(days=1)),
        PurchaseRequest(material_id=items["PIN-02"].id, quantity=6, needed_by=None, note="Bajó del mínimo", who="Almacén", asked_at=now - timedelta(hours=5)),
    ])
    db.flush()


CHECKS = [
    # Familia (vacía vale para todas) y qué se revisa.
    (None, "Medidas según el plano"), (None, "Sin golpes ni rebabas"), ("concreto", "Sin fisuras a simple vista"),
    ("fibra", "Lámina sin burbujas"), ("acp", "Lámina sin burbujas"), ("poste", "Soldadura continua y limpia"), ("grande", "Soldadura continua y limpia"),
]
INSPECTIONS = [
    # Días atrás, O.P.P., revisadas, aprobadas, problema, y en qué terminó con su explicación.
    (3, "OPP-0198", 30, 27, "Fisuras en la base", "reparado", "Se resanó la base y vuelve a revisión"),
    (2, "OPP-0201", 20, 20, "", None, ""),
    (1, "OPP-0198", 30, 28, "Golpes en el borde", None, ""),
]
CREWS = [("Cuadrilla 1", "Mario Tello", "000 000 201"), ("Cuadrilla 2", "Rosa Luna", "000 000 202")]


def _seed_quality(db: Session, now: datetime) -> None:
    families = {f.code: f.id for f in nucleo.families(db)}
    db.add_all(CheckItem(family_id=families[f] if f else None, text=t) for f, t in CHECKS)
    lines = {l.code: l for l in pedidos.lines(db)}
    codes = {i: c for c, i in families.items()}
    for days, code, quantity, passed, problem, outcome, resolution in INSPECTIONS:
        at = now - timedelta(days=days)
        points = [t for f, t in CHECKS if f in (None, codes[lines[code].family_id])]
        item = Inspection(line_id=lines[code].id, quantity=quantity, passed=passed, at=at, who="Calidad")
        # Si algo no pasó, el último punto de la lista es el que no cumplió.
        item.results = [InspectionResult(text=t, ok=not problem or t != points[-1]) for t in points]
        db.add(item)
        db.flush()
        if problem:
            number = f"NC-{len(db.scalars(select(Nonconformity.id)).all()) + 1:04d}"
            db.add(Nonconformity(
                number=number, inspection_id=item.id, quantity=quantity - passed, problem=problem, outcome=outcome, resolution=resolution,
                closed_at=at + timedelta(hours=3) if outcome else None, closed_by="Calidad" if outcome else "",
            ))
            db.flush()


def _seed_shipping(db: Session, today: date) -> None:
    teams = [Crew(name=name, lead=lead, phone=phone) for name, lead, phone in CREWS]
    db.add_all(teams)
    orders = {o.number: o.id for o in pedidos.orders(db)}
    lines = {l.code: l.id for l in pedidos.lines(db)}
    sent = Dispatch(
        number="DES-0001", order_id=orders["PV-0407"], planned_on=today - timedelta(days=1), address="Av. Inventada 100, Lima", receiver="Lucía Paredes",
        transport="Camión propio", status="entregado", delivered_on=today - timedelta(days=1), received_by="Lucía Paredes",
        lines=[DispatchLine(line_id=lines["OPP-0198"], quantity=40)],
    )
    planned = Dispatch(
        number="DES-0002", order_id=orders["PV-0409"], planned_on=today + timedelta(days=1), address="Plaza de Ejemplo s/n", receiver="Elena Ríos",
        transport="Camión propio", lines=[DispatchLine(line_id=lines["OPP-0201"], quantity=12)],
    )
    db.add(sent)
    db.flush()
    db.add(planned)
    db.flush()
    db.add(Installation(number="INS-0001", dispatch_id=sent.id, crew_id=teams[0].id, starts_on=today, ends_on=today + timedelta(days=2), status="en_curso"))
    db.flush()


MACHINES = [
    # Código, nombre, área, cada cuántos días le toca y hace cuántos fue el último.
    ("MAQ-01", "Cortadora de plancha", "met", 90, 95), ("MAQ-02", "Soldadora 1", "met", 60, 20), ("MAQ-03", "Mezcladora de concreto", "con", 30, 24),
    ("MAQ-04", "Impresora de lámina", "imp", 45, 10), ("MAQ-05", "Compresora de pintura", "pin", 60, 41), ("MAQ-06", "Sierra de banco", "mad", None, None),
]


def _seed_machines(db: Session, now: datetime) -> None:
    today = now.date()
    areas = {a.code: a.id for a in nucleo.areas(db)}
    items = {
        code: Machine(code=code, name=name, area_id=areas[area], every_days=every, due_from=today - timedelta(days=ago) if ago is not None else None)
        for code, name, area, every, ago in MACHINES
    }
    db.add_all(items.values())
    db.flush()
    done = now - timedelta(days=20)
    for i, order in enumerate([
        MaintenanceOrder(machine_id=items["MAQ-02"].id, kind="preventivo", problem="Revisión general y cambio de cables", stops=True, planned_on=done.date(), status="cerrada", solution="Se cambiaron los cables y se probó", opened_at=done - timedelta(days=2), opened_by="Mantenimiento", closed_at=done, closed_by="Mantenimiento"),
        MaintenanceOrder(machine_id=items["MAQ-05"].id, kind="correctivo", problem="Pierde presión por la manguera", stops=False, planned_on=today + timedelta(days=1), opened_at=now - timedelta(hours=6), opened_by="Supervisión"),
        MaintenanceOrder(machine_id=items["MAQ-06"].id, kind="correctivo", problem="El motor no arranca", stops=True, planned_on=today, status="en_curso", opened_at=now - timedelta(hours=26), opened_by="Supervisión"),
    ], start=1):
        order.number = f"OM-{i:04d}"
        db.add(order)
        db.flush()
