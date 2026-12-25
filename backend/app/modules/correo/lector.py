"""Lee un correo y propone un borrador de pedido. No toca la base: lo confirma una persona."""

import hashlib
import io
import re
import unicodedata
import zipfile
from collections.abc import Callable, Iterable, Sequence
from dataclasses import dataclass, field
from datetime import date, datetime
from email import message_from_bytes, policy
from email.message import EmailMessage
from html.parser import HTMLParser
from typing import Any

from openpyxl import load_workbook
from pydantic import BaseModel

MAX_FILE = 5_000_000
MAX_UNZIPPED = 50_000_000
MAX_ROWS = 1000
MAX_LINES = 100
MAX_BODY = 20_000
MAX_CELL = 200

COLUMNS = {
    "opp": "O.P.P.", "producto": "Producto", "cantidad": "Cantidad", "area": "Área", "actividad": "Actividad",
    "minutos": "Minutos", "tipo": "Tipo",
}
FIELDS = {
    "pedido": "number", "pedidodeventa": "number", "cotizacion": "quote", "cliente": "customer",
    "fechacomercial": "commercial", "fechaplaneada": "planned",
}
Row = Sequence[Any]


class DraftLine(BaseModel):
    code: str = ""
    product: str
    quantity: str


class Draft(BaseModel):
    """Lo que se pudo leer. Lo que falta queda vacío: no se inventa."""

    number: str = ""
    quote: str = ""
    customer: str = ""
    commercial: date | None = None
    planned: date | None = None
    lines: list[DraftLine] = []
    breakdown: str = ""
    """El desglose, listo para la misma casilla donde se pega desde Excel (RF-03)."""


Interpreter = Callable[[str], Draft | None]
"""Quien entiende el texto libre: una IA o un simulador. Cambiar de proveedor es pasar otra función."""


@dataclass(frozen=True)
class Mail:
    message_id: str
    sender: str
    subject: str
    body: str
    tables: list[list[Row]] = field(default_factory=list)
    problems: list[str] = field(default_factory=list)


def _plain(value: Any) -> str:
    text = unicodedata.normalize("NFD", str(value or "")).lower()
    return re.sub(r"[^a-z0-9]", "", text)


def _text(value: Any) -> str:
    if value is None:
        return ""
    if isinstance(value, float) and value.is_integer():
        value = int(value)
    # PostgreSQL no guarda el carácter nulo, y un tabulador partiría la fila.
    return re.sub(r"\s+", " ", str(value).replace("\0", "")).strip()[:MAX_CELL]


def _date(value: Any) -> date | None:
    if isinstance(value, datetime):
        return value.date()
    if isinstance(value, date):
        return value
    for pattern in ("%Y-%m-%d", "%d/%m/%Y"):
        try:
            return datetime.strptime(_text(value), pattern).date()
        except ValueError:
            continue
    return None


# ---------- El mensaje ----------


class _Text(HTMLParser):
    def __init__(self) -> None:
        super().__init__()
        self.parts: list[str] = []
        self.hidden = 0

    def handle_starttag(self, tag: str, attrs: object) -> None:
        self.hidden += tag in ("style", "script")
        if tag in ("br", "p", "div", "tr", "li"):
            self.parts.append("\n")

    def handle_endtag(self, tag: str) -> None:
        self.hidden -= tag in ("style", "script") and self.hidden > 0

    def handle_data(self, data: str) -> None:
        if not self.hidden:
            self.parts.append(data)


def _body(message: EmailMessage) -> str:
    part = message.get_body(("plain", "html"))
    if part is None:
        return ""
    try:
        text = part.get_content()
    except (LookupError, KeyError, ValueError):
        return ""
    if part.get_content_type() == "text/html":
        parser = _Text()
        parser.feed(text)
        text = "".join(parser.parts)
    return text.replace("\0", "").replace("\r\n", "\n").strip()[:MAX_BODY]


def _sheets(content: bytes) -> list[list[Row]]:
    """Las hojas de un Excel. Con límites: el archivo llega de fuera."""
    if len(content) > MAX_FILE:
        raise ValueError("pesa demasiado")
    with zipfile.ZipFile(io.BytesIO(content)) as pack:
        if sum(item.file_size for item in pack.infolist()) > MAX_UNZIPPED:
            raise ValueError("pesa demasiado al abrirlo")
    book = load_workbook(io.BytesIO(content), read_only=True, data_only=True)
    try:
        return [list(sheet.iter_rows(max_row=MAX_ROWS, max_col=40, values_only=True)) for sheet in book.worksheets[:10]]
    finally:
        book.close()


def read(raw: bytes) -> Mail:
    message = message_from_bytes(raw, _class=EmailMessage, policy=policy.default)
    tables, problems = [], []
    for part in message.iter_attachments():
        name = _text(part.get_filename() or "")
        if not name.lower().endswith(".xlsx"):
            if name:
                problems.append(f"No se leyó «{name}»: solo se leen archivos .xlsx.")
            continue
        try:
            tables += _sheets(part.get_payload(decode=True) or b"")
        except Exception:  # noqa: BLE001  (un archivo dañado puede fallar de muchas formas y no debe parar la bandeja)
            problems.append(f"No se pudo abrir «{name}».")
    return Mail(
        message_id=hashlib.sha256(str(message["message-id"] or "").strip().encode() or raw).hexdigest(),
        sender=_text(message["from"]), subject=_text(message["subject"]), body=_body(message), tables=tables, problems=problems,
    )


# ---------- El borrador ----------


def _head(pairs: Iterable[tuple[Any, Any]]) -> dict[str, Any]:
    found: dict[str, Any] = {}
    for label, value in pairs:
        key = FIELDS.get(_plain(label))
        if key and key not in found:
            found[key] = _date(value) if key in ("commercial", "planned") else _text(value)[:200 if key in ("quote", "customer") else 40]
    return {k: v for k, v in found.items() if v}


def from_table(rows: Sequence[Row]) -> Draft | None:
    """Busca las siete columnas del desglose, en cualquier orden y a cualquier altura."""
    for at, header in enumerate(rows):
        where = {_plain(cell): i for i, cell in reversed(list(enumerate(header))) if _plain(cell) in COLUMNS}
        if len(where) == len(COLUMNS):
            break
    else:
        return None
    body = []
    for row in rows[at + 1:]:
        cells = [_text(row[where[name]]) if where[name] < len(row) else "" for name in COLUMNS]
        if not any(cells):
            break
        body.append(cells)
    if not body:
        return None
    lines: dict[str, DraftLine] = {}
    for code, product, quantity, *_ in body:
        if code and len(lines) < MAX_LINES:
            lines.setdefault(code, DraftLine(code=code, product=product, quantity=quantity))
    pairs = [(row[i], row[i + 1]) for row in rows[:at] for i in range(len(row) - 1)]
    return Draft(
        **_head(pairs), lines=list(lines.values()),
        breakdown="\n".join("\t".join(cells) for cells in [list(COLUMNS.values()), *body]),
    )


def _pairs(body: str) -> list[tuple[str, str]]:
    return [(label, value) for label, colon, value in (line.partition(":") for line in body.splitlines()) if colon]


def simulated(text: str) -> Draft | None:
    """Hace de IA en las pruebas: entiende «30 señales…» en líneas sueltas. No usa la red ni cuesta nada."""
    lines = [
        DraftLine(product=_text(m[2]), quantity=m[1])
        for m in re.finditer(r"^[-*•\s]*([1-9]\d{0,5})\s+([^\W\d].{2,})$", text, re.MULTILINE)
    ][:MAX_LINES]
    return Draft(**_head(_pairs(text)), lines=lines) if lines else None


def propose(mail: Mail, interpret: Interpreter | None = None) -> tuple[Draft | None, str]:
    """El borrador y cómo se leyó: `tabla`, `ia` o `nada`. La IA solo entra si no hay tabla (RNF-01)."""
    for rows in [*mail.tables, [line.split("\t") for line in mail.body.splitlines()]]:
        if draft := from_table(rows):
            head = _head(_pairs(mail.body))
            missing = {k: v for k, v in head.items() if not getattr(draft, k)}
            return draft.model_copy(update=missing), "tabla"
    if interpret and (draft := interpret(f"{mail.subject}\n{mail.body}")):
        return draft, "ia"
    return None, "nada"
