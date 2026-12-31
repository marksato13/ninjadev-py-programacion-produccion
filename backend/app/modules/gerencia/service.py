"""Gerencia: las cuentas de todas las áreas, con el mismo corte. Solo lee."""

from collections.abc import Sequence
from dataclasses import dataclass
from datetime import date, datetime, timedelta
from decimal import Decimal

from sqlalchemy.orm import Session

from app.modules.almacen import service as almacen
from app.modules.calidad import service as calidad
from app.modules.compras import service as compras
from app.modules.despacho import service as despacho
from app.modules.mantenimiento import service as mantenimiento
from app.modules.pedidos import service as pedidos
from app.modules.tablero import informes
from app.modules.ventas import service as ventas

ZERO = Decimal(0)


@dataclass(frozen=True)
class Sales:
    requests_new: int
    quotes_waiting: int
    quotes_amount: Decimal
    """Sin impuesto, de las que esperan respuesta."""
    won: int
    lost: int


@dataclass(frozen=True)
class Supply:
    missing: int
    """Materiales que hay que pedir."""
    requests_pending: int
    orders_open: int
    orders_amount: Decimal
    orders_late: int


@dataclass(frozen=True)
class Checks:
    reviewed: int
    passed: int
    issues_open: int


@dataclass(frozen=True)
class Shipping:
    open: int
    late: int
    delivered: int
    on_time: int
    installations_open: int


@dataclass(frozen=True)
class Machines:
    total: int
    stopped: int
    overdue: int


@dataclass(frozen=True)
class Journey:
    """Un pedido de principio a fin, en unidades."""

    order: str
    customer: str
    commercial: date
    units: int
    approved: int
    stored: int
    delivered: int
    late: bool


@dataclass(frozen=True)
class Summary:
    sales: Sales
    production: informes.Standing
    supply: Supply
    quality: Checks
    shipping: Shipping
    maintenance: Machines
    orders: list[Journey]


def summary(db: Session, now: datetime, days: int) -> Summary:
    """`days` es cuántos días atrás cuentan las inspecciones y las entregas. Lo demás es la foto de ahora."""
    today, since = now.date(), now.date() - timedelta(days=days)
    quotes = ventas.quotes(db)
    waiting = [q for q in quotes if q.status == "enviada"]
    buying = [o for o in compras.orders(db) if o.status == "emitida"]
    checked = [i for i in calidad.inspections(db) if i.at.date() > since]
    trips = despacho.dispatches(db)
    leaving = [d for d in trips if d.status in ("programado", "en_ruta")]
    arrived = [d for d in trips if d.delivered_on and d.delivered_on > since]
    coming = compras.incoming(db)
    machines = [m for m in mantenimiento.machines(db) if m.machine.active]
    return Summary(
        sales=Sales(
            requests_new=sum(r.status == "nueva" for r in ventas.requests(db)), quotes_waiting=len(waiting),
            quotes_amount=sum((ventas.totals(q).subtotal for q in waiting), ZERO),
            won=sum(q.status in ("aceptada", "pedido") for q in quotes), lost=sum(q.status == "rechazada" for q in quotes),
        ),
        production=informes.standing(db, now),
        supply=Supply(
            missing=sum(h.missing(coming.get(h.material.id, ZERO)) > 0 for h in almacen.holdings(db)), requests_pending=sum(r.status == "pendiente" for r in compras.requests(db)), orders_open=len(buying),
            orders_amount=sum((l.quantity * l.unit_price for o in buying for l in o.lines), ZERO), orders_late=sum(o.expected_on < today for o in buying),
        ),
        quality=Checks(sum(i.quantity for i in checked), sum(i.passed for i in checked), sum(n.outcome is None for n in calidad.issues(db))),
        shipping=Shipping(
            open=len(leaving), late=sum(d.planned_on < today for d in leaving), delivered=len(arrived), on_time=sum(d.delivered_on <= d.planned_on for d in arrived if d.delivered_on),
            installations_open=sum(i.status in ("programada", "en_curso") for i in despacho.installations(db)),
        ),
        maintenance=Machines(len(machines), sum(m.stopped for m in machines), sum(m.overdue(today) for m in machines)),
        orders=_journeys(db, today, trips),
    )


def _journeys(db: Session, today: date, trips: Sequence[despacho.Dispatch]) -> list[Journey]:
    given: dict[int, int] = {}
    for trip in trips:
        if trip.status == "entregado":
            for l in trip.lines:
                given[l.line_id] = given.get(l.line_id, 0) + l.quantity
    lines: dict[str, list[despacho.Outgoing]] = {}
    for o in despacho.outgoing(db):
        lines.setdefault(o.line.order, []).append(o)
    result = []
    for order in pedidos.orders(db):
        own = lines.get(order.number, [])
        units, delivered = sum(o.line.quantity for o in own), sum(given.get(o.line.id, 0) for o in own)
        if delivered < units:
            # La fecha del pedido es la más próxima de las que le falta entregar.
            commercial = min(o.line.commercial for o in own if given.get(o.line.id, 0) < o.line.quantity)
            result.append(Journey(
                order.number, order.customer, commercial, units, sum(o.approved for o in own), sum(o.stored for o in own), delivered, commercial < today,
            ))
    return sorted(result, key=lambda j: (j.commercial, j.order))
