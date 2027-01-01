"""Códigos de un solo uso por tiempo (RFC 6238), los de cualquier app de verificación. Funciones puras."""

import base64
import hashlib
import hmac
from urllib.parse import quote, urlencode

PERIOD = 30
DIGITS = 6
DRIFT = 1
"""Pasos de margen a cada lado, por si el reloj del teléfono va algo adelantado o atrasado."""


def code_at(secret: str, step: int) -> str:
    digest = hmac.new(base64.b32decode(secret), step.to_bytes(8, "big"), hashlib.sha1).digest()
    start = digest[-1] & 0xF
    return str((int.from_bytes(digest[start:start + 4], "big") & 0x7FFFFFFF) % 10**DIGITS).zfill(DIGITS)


def matching_step(secret: str, code: str, seconds: float, after: int) -> int | None:
    """El paso al que corresponde el código, si es posterior al último usado: uno ya gastado no vale otra vez."""
    now = int(seconds) // PERIOD
    valid = [s for s in range(now - DRIFT, now + DRIFT + 1) if s > after and hmac.compare_digest(code_at(secret, s).encode(), code.encode())]
    return valid[-1] if valid else None


def uri(secret: str, username: str, issuer: str) -> str:
    """Lo que lleva el código QR."""
    return f"otpauth://totp/{quote(f'{issuer}:{username}')}?{urlencode({'secret': secret, 'issuer': issuer}, quote_via=quote)}"
