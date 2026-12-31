"""Errores que la persona puede entender y corregir."""

import logging

from fastapi import FastAPI, Request
from fastapi.responses import JSONResponse
from sqlalchemy.exc import IntegrityError, OperationalError

logger = logging.getLogger("uvicorn.error")

CONSTRAINTS = {
    "uq_customer_orders_number": "Ese número de pedido ya está registrado.",
    "uq_order_lines_code": "Una de las O.P.P. ya existe en otro pedido.",
    "fk_reservations_line_id": "Una de esas O.P.P. ya tiene materiales reservados. Quita la reserva en Almacén.",
    "fk_stock_moves_line_id": "A una de esas O.P.P. ya se le entregó material.",
    "fk_inspections_line_id": "Una de esas O.P.P. ya pasó por Calidad.",
    "fk_dispatches_order_id": "Ese pedido ya tiene despachos.",
    "fk_dispatch_lines_line_id": "Una de esas O.P.P. ya está en un despacho.",
    "delivered_quantity": "No se puede entregar más de lo que falta.",
}


class RuleError(Exception):
    def __init__(self, status: int, detail: str, errors: list[dict[str, object]] | None = None) -> None:
        super().__init__(detail)
        self.status = status
        self.detail = detail
        self.errors = errors or []


def not_found(what: str) -> RuleError:
    return RuleError(404, f"No existe {what}.")


def install(app: FastAPI) -> None:
    @app.exception_handler(RuleError)
    def rule(_: Request, error: RuleError) -> JSONResponse:
        return JSONResponse({"detail": error.detail, "errors": error.errors}, error.status)

    @app.exception_handler(IntegrityError)
    def integrity(_: Request, error: IntegrityError) -> JSONResponse:
        """La base rechazó el cambio: no se guardó nada."""
        diag = getattr(error.orig, "diag", None)
        name = getattr(diag, "constraint_name", None) or ""
        return JSONResponse({"detail": CONSTRAINTS.get(name, "Los datos no cumplen una regla. No se guardó nada."), "errors": []}, 409)

    @app.exception_handler(OperationalError)
    def unavailable(_: Request, error: OperationalError) -> JSONResponse:
        logger.error("La base no responde: %s", error.orig)
        return JSONResponse({"detail": "La base de datos no responde. No se guardó nada; prueba en un momento.", "errors": []}, 503)
