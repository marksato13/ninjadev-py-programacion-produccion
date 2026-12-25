"""Lee un buzón de Microsoft 365 con Microsoft Graph. Solo pide y descarga: no envía, no mueve y no borra.

Está apagado mientras falte alguna de las cuatro variables `OUTLOOK_…`. La clave no se escribe en los registros.
"""

import hashlib
import json
import os
import re
from collections.abc import Callable, Collection, Iterator
from dataclasses import dataclass, field, replace
from datetime import UTC, datetime
from email import message_from_bytes, policy
from email.message import EmailMessage
from http.client import HTTPException
from typing import Any
from urllib.error import HTTPError
from urllib.parse import quote, urlencode
from urllib.request import HTTPRedirectHandler, Request, build_opener

from . import lector

LOGIN = "https://login.microsoftonline.com"
GRAPH = "https://graph.microsoft.com/"
TIMEOUT = 20
MAX_MESSAGE = 10_000_000
MAX_LIST = 2_000_000
MAX_PAGES = 40
MAX_NEW = 20
"""Correos que se descargan en una consulta. Los demás esperan a la siguiente."""
MAX_FAILED = 3


class OutlookError(Exception):
    """No se pudo leer el buzón. El texto se enseña en pantalla: sin claves ni respuestas de Microsoft."""


class _TooBig(Exception):
    pass


@dataclass(frozen=True)
class Config:
    tenant: str
    client: str
    secret: str = field(repr=False)
    mailbox: str


def config() -> Config | None:
    values = [os.environ.get(f"OUTLOOK_{name}", "").strip() for name in ("TENANT", "CLIENT_ID", "CLIENT_SECRET", "MAILBOX")]
    return Config(*values) if all(values) else None


# ---------- La red ----------


Fetch = Callable[[Request, int], bytes]
"""Hace la petición y devuelve como mucho tantos bytes. En las pruebas es un Outlook simulado."""


class _NoRedirect(HTTPRedirectHandler):
    def redirect_request(self, *args: Any, **kwargs: Any) -> None:
        """Una redirección se llevaría el permiso de lectura a otra dirección: se trata como un fallo."""
        return None


_opener = build_opener(_NoRedirect)


def fetch(request: Request, limit: int) -> bytes:
    with _opener.open(request, timeout=TIMEOUT) as response:
        return response.read(limit)


def _ask(get: Fetch, request: Request, limit: int) -> bytes:
    try:
        content = get(request, limit + 1)
    except HTTPError as error:
        error.close()
        if error.code in (400, 401):
            raise OutlookError("Microsoft no aceptó los datos de acceso. Puede que la clave haya caducado.") from None
        if error.code == 403:
            raise OutlookError("Microsoft no da permiso para leer ese buzón.") from None
        if error.code == 404:
            raise LookupError from None
        raise OutlookError(f"Microsoft respondió con un error ({error.code}). Se vuelve a intentar.") from None
    except (OSError, HTTPException):
        raise OutlookError("Microsoft no respondió. Se vuelve a intentar.") from None
    if len(content) > limit:
        raise _TooBig
    return content


def _json(get: Fetch, request: Request) -> dict[str, Any]:
    try:
        answer = json.loads(_ask(get, request, MAX_LIST))
    except LookupError:
        raise OutlookError("Microsoft no encuentra ese buzón.") from None
    except (ValueError, _TooBig):
        answer = None
    if not isinstance(answer, dict):
        raise OutlookError("Microsoft dio una respuesta que no se entiende.")
    return answer


def _token(get: Fetch, access: Config) -> str:
    form = {
        "client_id": access.client, "client_secret": access.secret, "scope": f"{GRAPH}.default", "grant_type": "client_credentials",
    }
    answer = _json(get, Request(f"{LOGIN}/{quote(access.tenant, safe='')}/oauth2/v2.0/token", urlencode(form).encode()))
    if not isinstance(token := answer.get("access_token"), str):
        raise OutlookError("Microsoft dio una respuesta que no se entiende.")
    return token


# ---------- De quién es ----------


def allowed(address: str, senders: Collection[str]) -> bool:
    address = address.lower()
    return address in senders or f"@{address.rpartition('@')[2]}" in senders


def _verified(message: EmailMessage, address: str) -> bool:
    """Microsoft comprobó que el correo sale de ese dominio (`compauth=pass`): el remitente escrito se puede falsificar.

    Si hay dos veredictos, uno pudo ponerlo quien envía: no vale ninguno.
    """
    verdicts = [text for value in message.get_all("authentication-results", []) if "compauth=" in (text := str(value).lower())]
    if len(verdicts) != 1:
        return False
    domain = re.escape(address.rpartition("@")[2])
    return bool(re.search(r"(^|;)\s*compauth=pass(\s|;|$)", verdicts[0]) and re.search(rf"\sheader\.from={domain}(\s|;|$)", verdicts[0]))


def _authors(message: EmailMessage) -> list[str]:
    return [a.addr_spec.lower() for header in message.get_all("from", []) for a in header.addresses]


# ---------- Los correos ----------


def _listed(get: Fetch, headers: dict[str, str], access: Config, since: datetime) -> Iterator[dict[str, Any]]:
    query = urlencode({
        "$select": "id,internetMessageId,from,subject", "$top": 50, "$orderby": "receivedDateTime",
        "$filter": f"receivedDateTime ge {since.astimezone(UTC):%Y-%m-%dT%H:%M:%SZ}",
    }, quote_via=quote)
    url = f"{GRAPH}v1.0/users/{quote(access.mailbox, safe='')}/mailFolders/inbox/messages?{query}"
    for _ in range(MAX_PAGES):
        page = _json(get, Request(url, headers=headers))
        yield from page.get("value", [])
        url = page.get("@odata.nextLink", "")
        if not url:
            return
        if not url.startswith(GRAPH):
            raise OutlookError("Microsoft dio una respuesta que no se entiende.")
    raise OutlookError("El buzón tiene demasiados correos. Usa uno solo para los pedidos.")


def _open(raw: bytes, address: str) -> lector.Mail | str:
    """El correo leído, o por qué no se leyó."""
    try:
        message = message_from_bytes(raw, _class=EmailMessage, policy=policy.default)
        if _authors(message) != [address] or not _verified(message, address):
            return "Microsoft no confirma que lo haya enviado ese remitente. No se leyó: compruébalo en Outlook."
        return lector.read(raw)
    except Exception:  # noqa: BLE001  (un correo mal formado puede fallar de muchas formas y no debe parar la bandeja)
        return "No se pudo leer el correo. Ábrelo en Outlook."


@dataclass(frozen=True)
class Arrived:
    mails: list[tuple[str, lector.Mail]]
    """Cada correo con la dirección de quien lo envía."""
    problem: str = ""


def arrived(access: Config, since: datetime, senders: Collection[str], known: Collection[str], get: Fetch = fetch) -> Arrived:
    """Los correos nuevos de los remitentes autorizados. De los demás no se descarga ni se guarda nada.

    Un fallo a mitad no pierde lo que ya se leyó.
    """
    found: dict[str, tuple[str, lector.Mail]] = {}
    try:
        problem = _collect(found, access, since, senders, known, get)
    except OutlookError as error:
        problem = str(error)
    return Arrived(list(found.values()), problem)


def _collect(
    found: dict[str, tuple[str, lector.Mail]], access: Config, since: datetime, senders: Collection[str], known: Collection[str], get: Fetch,
) -> str:
    """Llena `found` y devuelve el último fallo. Un correo que falla no tapa a los siguientes."""
    headers = {"Authorization": f"Bearer {_token(get, access)}"}
    problem, failed = "", 0
    for item in _listed(get, headers, access, since):
        address = str(((item.get("from") or {}).get("emailAddress") or {}).get("address") or "").lower()
        key = hashlib.sha256(str(item.get("internetMessageId") or item["id"]).strip().encode()).hexdigest()
        if key in known or key in found or not allowed(address, senders):
            continue
        try:
            url = f"{GRAPH}v1.0/users/{quote(access.mailbox, safe='')}/messages/{quote(item['id'], safe='')}/$value"
            result = _open(_ask(get, Request(url, headers=headers), MAX_MESSAGE), address)
        except LookupError:
            continue  # lo movieron o lo borraron mientras se leía
        except OutlookError as error:
            problem, failed = str(error), failed + 1
            if failed == MAX_FAILED:
                break
            continue
        except _TooBig:
            result = "El correo pesa demasiado. Ábrelo en Outlook."
        if isinstance(result, str):
            result = lector.Mail(message_id=key, sender=address, subject=lector.clean(item.get("subject")), body="", problems=[result])
        found[key] = address, replace(result, message_id=key)
        if len(found) == MAX_NEW:
            break
    return problem
