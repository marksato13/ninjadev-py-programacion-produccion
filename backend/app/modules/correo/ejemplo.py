"""Correos inventados para probar el recorrido entero: se escriben, se leen y se proponen como los de verdad."""

import io
from datetime import date, timedelta
from email.message import EmailMessage

from openpyxl import Workbook

HEADER = ["O.P.P.", "Producto", "Cantidad", "Área", "Actividad", "Minutos", "Tipo"]


def _mail(key: str, sender: str, subject: str, body: str) -> EmailMessage:
    mail = EmailMessage()
    mail["Message-ID"] = f"<{key}@ejemplo.invalid>"
    mail["From"] = f"{sender} <{key}@ejemplo.invalid>"
    mail["To"] = "pedidos@ejemplo.invalid"
    mail["Subject"] = subject
    mail.set_content(body)
    return mail


def mails(today: date) -> list[bytes]:
    commercial = today + timedelta(days=14)
    book = Workbook()
    sheet = book.active
    for row in [
        ["Pedido de venta", "PV-0501"], ["Cliente", "Municipalidad inventada"], ["Cotización", "COT-1301"],
        ["Fecha comercial", commercial], [], HEADER,
        ["OPP-0501", "Señal en fibra 60 × 60 cm", 20, "Impresión", "Impresión", 24, "lote"],
        ["OPP-0501", "Señal en fibra 60 × 60 cm", 20, "Ensamble", "Pegado y perfilado", 8, "unidad"],
        ["OPP-0502", "Poste metálico 3 m", 8, "Carp. metálica", "Corte y perforado", 20, "unidad"],
        ["OPP-0502", "Poste metálico 3 m", 8, "Pintura", "Base y franjas", 30, "unidad"],
    ]:
        sheet.append(row)
    file = io.BytesIO()
    book.save(file)
    excel = _mail("excel", "Ventas de ejemplo", "Pedido PV-0501 con desglose", "Buenos días, adjunto el desglose del pedido.\n")
    excel.add_attachment(
        file.getvalue(), maintype="application", subtype="vnd.openxmlformats-officedocument.spreadsheetml.sheet", filename="desglose.xlsx",
    )
    free = _mail(
        "texto", "Obra de ejemplo", "Pedido urgente para obra",
        f"Buenas tardes:\n\nPedido: PV-0502\nCliente: Constructora inventada\nFecha comercial: {commercial:%d/%m/%Y}\n\n"
        "Necesitamos lo siguiente:\n- 15 señales en fibra 75 × 75 cm\n- 15 postes metálicos 3 m\n\nGracias.\n",
    )
    other = _mail("consulta", "Proveedor de ejemplo", "Consulta sobre horario de recepción", "¿Hasta qué hora reciben material el sábado?\n")
    return [m.as_bytes() for m in (excel, free, other)]
