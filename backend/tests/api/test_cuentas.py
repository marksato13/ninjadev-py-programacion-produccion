import pytest

from .conftest import ok

ROUTES = [
    ("GET", "/session"), ("GET", "/plan"), ("GET", "/plan/version"), ("GET", "/mails"), ("POST", "/mails/sample"), ("POST", "/mails/prepare"), ("PUT", "/mails/1"),
    ("GET", "/mailbox"), ("POST", "/mailbox/senders"), ("DELETE", "/mailbox/senders/1"), ("PUT", "/mailbox/days"),
    ("POST", "/orders"), ("POST", "/orders/preview"), ("POST", "/orders/PV-0409/cancellation"),
    ("POST", "/lines/OPP-0201/deliveries"), ("POST", "/reschedule/preview"), ("POST", "/reschedule"), ("PUT", "/blocks/1/people"),
    ("PUT", "/areas/con/days/2026-12-02/present"), ("PUT", "/areas/con/days/2026-12-02/overtime"), ("POST", "/areas/con/staff"),
    ("PUT", "/blocks/1/progress"), ("POST", "/waits"), ("POST", "/waits/1/close"), ("POST", "/changes/1/undo"), ("POST", "/demo/reset"),
    ("PUT", "/orders/PV-0409"), ("GET", "/holidays"), ("POST", "/holidays"), ("DELETE", "/holidays/1"), ("GET", "/catalog"),
    ("POST", "/catalog"), ("PUT", "/catalog/1"), ("GET", "/users"), ("POST", "/users"), ("PUT", "/users/1"),
    ("PUT", "/session/password"), ("GET", "/session/second-factor"), ("POST", "/session/second-factor"), ("PUT", "/session/second-factor"),
    ("POST", "/session/second-factor/off"), ("POST", "/users/1/password-link"), ("DELETE", "/users/1/second-factor"), ("GET", "/changes"), ("GET", "/roles"), ("PUT", "/roles/ventas/permissions"),
    ("GET", "/web"), ("POST", "/web/products"), ("PUT", "/web/products/1"), ("POST", "/web/articles"), ("PUT", "/web/articles/1"), ("DELETE", "/web/articles/1"),
    ("GET", "/sales/requests"), ("PUT", "/sales/requests/1/status"), ("GET", "/sales/customers"), ("POST", "/sales/customers"), ("PUT", "/sales/customers/1"),
    ("POST", "/sales/customers/1/contacts"), ("PUT", "/sales/customers/1/contacts/1"), ("DELETE", "/sales/customers/1/contacts/1"),
    ("GET", "/stock/materials"), ("GET", "/stock/lines"), ("POST", "/stock/materials"), ("PUT", "/stock/materials/1"), ("PUT", "/stock/materials/1/needs"),
    ("GET", "/stock/materials/1/moves"), ("POST", "/stock/materials/1/moves"),
    ("GET", "/maintenance/machines"), ("POST", "/maintenance/machines"), ("PUT", "/maintenance/machines/1"), ("GET", "/maintenance/orders"), ("POST", "/maintenance/orders"),
    ("PUT", "/maintenance/orders/1/status"), ("GET", "/management/summary"),
    ("GET", "/quality/checklist"), ("POST", "/quality/checklist"), ("PUT", "/quality/checklist/1"), ("GET", "/quality/lines"), ("GET", "/quality/inspections"),
    ("POST", "/quality/inspections"), ("GET", "/quality/issues"), ("PUT", "/quality/issues/1/outcome"), ("GET", "/shipping/ready"), ("GET", "/shipping/dispatches"),
    ("POST", "/shipping/dispatches"), ("PUT", "/shipping/dispatches/1"), ("PUT", "/shipping/dispatches/1/status"), ("GET", "/shipping/crews"), ("POST", "/shipping/crews"),
    ("PUT", "/shipping/crews/1"), ("GET", "/shipping/installations"), ("POST", "/shipping/installations"), ("PUT", "/shipping/installations/1"), ("PUT", "/shipping/installations/1/status"),
    ("GET", "/purchases/suppliers"), ("POST", "/purchases/suppliers"), ("PUT", "/purchases/suppliers/1"), ("GET", "/purchases/requests"), ("POST", "/purchases/requests"),
    ("PUT", "/purchases/requests/1/status"), ("GET", "/purchases/orders"), ("POST", "/purchases/orders"), ("POST", "/purchases/orders/1/receipts"), ("PUT", "/purchases/orders/1/status"),
    ("GET", "/sales/quotes"), ("POST", "/sales/quotes"), ("PUT", "/sales/quotes/1"), ("PUT", "/sales/quotes/1/status"), ("GET", "/sales/ready"),
]


@pytest.mark.parametrize(("method", "path"), ROUTES)
def test_rnf03_sin_sesion_no_se_ve_ni_se_cambia_nada(client, method, path):
    assert client.request(method, path, json={}).status_code in (401, 422)
    client.cookies.set("sesion", "inventada")
    assert client.request(method, path).status_code in (401, 422)


def test_la_lista_de_rutas_protegidas_esta_completa(client):
    paths = client.get("/openapi.json").json()["paths"]
    public = {("get", "/health"), ("post", "/session"), ("delete", "/session"), ("post", "/session/recovery")}
    found = {(m, p) for p, methods in paths.items() for m in methods if not p.startswith("/public/")} - public
    assert len(found) == len(ROUTES), "hay una ruta nueva sin su prueba de acceso"


def test_entrar_y_salir(client, sql):
    data = ok(client.post("/session", json={"user": " Supervision ", "password": "demo"}))
    assert data["user"] | {"permissions": []} == {"user": "supervision", "name": "Supervision", "role": "supervision", "role_name": "Supervisión", "permissions": [], "setup_pending": False}
    assert "produccion.aprobar" in data["user"]["permissions"]
    assert sql("SELECT count(*) FROM sessions WHERE token_hash = :t", t=data["token"]).scalar_one() == 0, "el testigo no se guarda"
    client.cookies.set("sesion", data["token"])
    ok(client.get("/session"))
    assert client.delete("/session").status_code == 204
    assert client.get("/session").status_code == 401


def test_una_sesion_vencida_o_de_una_cuenta_dada_de_baja_no_entra(sup, pla, sql):
    sql("UPDATE sessions SET expires_at = now() - interval '1 minute' WHERE user_id = (SELECT id FROM users WHERE username = 'supervision')")
    assert sup.get("/plan/version").status_code == 401
    ok(pla.get("/plan/version"))
    sql("UPDATE users SET active = false")
    assert pla.get("/plan/version").status_code == 401


def test_cinco_fallos_seguidos_frenan_solo_a_quien_falla(client):
    def attempt(password, address="1.1.1.1"):
        return client.post("/session", json={"user": "supervision", "password": password}, headers={"x-forwarded-for": address})

    assert [attempt("mala").status_code for _ in range(5)] == [401] * 5
    blocked = attempt("demo")
    assert blocked.status_code == 429 and "Demasiados intentos" in blocked.json()["detail"]
    assert attempt("demo", "2.2.2.2").status_code == 200
