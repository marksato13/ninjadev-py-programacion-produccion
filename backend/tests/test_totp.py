"""Segundo factor: contra los valores publicados en el RFC 6238."""

import base64

import pytest

from app.modules.cuentas import totp

SECRET = base64.b32encode(b"12345678901234567890").decode()


@pytest.mark.parametrize(("seconds", "code"), [
    (59, "287082"), (1111111109, "081804"), (1111111111, "050471"), (1234567890, "005924"), (2000000000, "279037"), (20000000000, "353130"),
])
def test_los_codigos_son_los_de_la_norma(seconds, code):
    assert totp.code_at(SECRET, seconds // totp.PERIOD) == code


def test_margen_de_un_paso_y_ninguno_dos_veces():
    now, step = 1234567890, 1234567890 // totp.PERIOD
    for drift, valid in ((-2, False), (-1, True), (0, True), (1, True), (2, False)):
        found = totp.matching_step(SECRET, totp.code_at(SECRET, step + drift), now, 0)
        assert found == (step + drift if valid else None)
    assert totp.matching_step(SECRET, totp.code_at(SECRET, step), now, step) is None
    assert totp.matching_step(SECRET, "ñ", now, 0) is None and totp.matching_step(SECRET, "", now, 0) is None


def test_el_qr_lleva_la_cuenta_y_la_clave():
    assert totp.uri("ABC", "turno.noche", "Mi Empresa") == "otpauth://totp/Mi%20Empresa%3Aturno.noche?secret=ABC&issuer=Mi%20Empresa"
