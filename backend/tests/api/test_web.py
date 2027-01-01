"""Web pública: lo publicado se ve sin sesión, lo demás no; lo que se pide llega a Ventas."""

from app.modules.ventas import service as ventas_service

from .conftest import ok

PRODUCT = {"category": "vertical", "name": "Señal de prueba Ñandú", "drawing": "preventiva", "summary": "Corta.", "detail": "Larga.", "uses": ["Pruebas"], "published": False}
ASK = {"name": "Persona Inventada", "email": "alguien@ejemplo.test", "message": "Quiero dos señales.", "product": "Señales preventivas"}


def test_la_web_se_ve_sin_sesion(client):
    data = ok(client.get("/public/products"))
    assert len(data["categories"]) == 6 and {p["category"]["code"] for p in data["products"]} == {c["code"] for c in data["categories"]}
    one = data["products"][0]
    assert ok(client.get(f"/public/products/{one['slug']}")) == one
    articles = ok(client.get("/public/articles"))
    assert [a["published_on"] for a in articles] == sorted((a["published_on"] for a in articles), reverse=True)
    ok(client.get(f"/public/articles/{articles[0]['slug']}"))
    ok(client.get("/public/products/no-existe"), 404)


def test_un_borrador_no_sale_hasta_publicarse(client, as_role):
    admin = as_role("administracion")
    ok(admin.post("/web/products", json=PRODUCT), 201)
    ok(client.get("/public/products/senal-de-prueba-nandu"), 404)
    item = next(p for p in ok(admin.get("/web"))["products"] if p["name"] == PRODUCT["name"])
    ok(admin.put(f"/web/products/{item['id']}", json=PRODUCT | {"published": True, "name": "Otro nombre"}))
    assert ok(client.get("/public/products/senal-de-prueba-nandu"))["name"] == "Otro nombre", "la dirección no cambia con el nombre"
    assert admin.post("/web/products", json=PRODUCT | {"name": "Otro nombre"}).status_code == 409


def test_un_articulo_con_fecha_futura_espera(client, as_role):
    admin = as_role("administracion")
    article = {"title": "Mañana", "drawing": "cono", "summary": "s", "body": "b", "published_on": "2026-12-02"}
    ok(admin.post("/web/articles", json=article), 201)
    ok(client.get("/public/articles/manana"), 404)
    item = next(a for a in ok(admin.get("/web"))["articles"] if a["slug"] == "manana")
    ok(admin.put(f"/web/articles/{item['id']}", json=article | {"published_on": "2026-12-01"}))
    ok(client.get("/public/articles/manana"))
    ok(admin.delete(f"/web/articles/{item['id']}"))
    ok(client.get("/public/articles/manana"), 404)


def test_rnf03_solo_edita_la_web_quien_tiene_el_permiso(sup, as_role):
    assert sup.get("/web").status_code == 403
    assert as_role("ventas").post("/web/products", json=PRODUCT).status_code == 403


def test_una_solicitud_de_la_web_llega_a_ventas(client, as_role, sql):
    ok(client.post("/public/requests", json=ASK), 201)
    ventas = as_role("ventas")
    first = ok(ventas.get("/sales/requests"))[0]
    assert (first["name"], first["status"]) == (ASK["name"], "nueva")
    path = f"/sales/requests/{first['id']}/status"
    assert ventas.put(path, json={"status": "descartada"}).status_code == 422
    ok(ventas.put(path, json={"status": "descartada", "reason": "Repetida"}))
    assert next(r for r in ok(ventas.get("/sales/requests")) if r["id"] == first["id"])["reason"] == "Repetida"
    assert as_role("planificacion").put(path, json={"status": "nueva"}).status_code == 403
    assert as_role("compras").get("/sales/requests").status_code == 403
    # Los datos personales no quedan en el registro, que no se puede borrar.
    assert not sql("SELECT count(*) FROM change_rows WHERE table_name = 'sales_requests'").scalar_one()
    assert not sql("SELECT count(*) FROM changes WHERE summary LIKE '%Inventada%'").scalar_one()


def test_una_solicitud_incompleta_o_de_un_programa_no_entra(client, as_role):
    ventas = as_role("ventas")
    before = len(ok(ventas.get("/sales/requests")))
    assert client.post("/public/requests", json=ASK | {"email": ""}).json()["detail"].startswith("Deja un correo")
    assert client.post("/public/requests", json=ASK | {"email": "sin-arroba"}).status_code == 422
    ok(client.post("/public/requests", json=ASK | {"website": "http://ejemplo.test"}), 201)
    assert len(ok(ventas.get("/sales/requests"))) == before


def ask_from(client, address):
    return client.post("/public/requests", json=ASK, headers={"x-forwarded-for": f"1.1.1.1, {address}"}).status_code


def test_quien_abusa_del_formulario_no_lo_cierra_para_los_demas(client, monkeypatch):
    answers = [ask_from(client, "203.0.113.7") for _ in range(12)]
    assert answers == [201] * 10 + [429] * 2
    assert ask_from(client, "203.0.113.8") == 201
    # Cambiar de dirección dentro del mismo bloque IPv6 no da más intentos.
    assert [ask_from(client, f"2001:db8:0:1::{n}") for n in range(1, 12)] == [201] * 10 + [429]
    assert ask_from(client, "2001:db8:0:2::1") == 201
    monkeypatch.setenv("APP_NOW", "2026-12-01T16:41")
    assert ask_from(client, "203.0.113.7") == 201, "pasada una hora, vuelve a poder"


def test_un_programa_no_puede_llenar_la_bandeja_desde_muchas_direcciones(client, monkeypatch):
    monkeypatch.setattr(ventas_service, "MAX_PER_HOUR", 15)
    assert [ask_from(client, f"198.51.100.{n}") for n in range(20)].count(429) >= 5
    assert ask_from(client, "203.0.113.9") == 429


def test_pedir_por_la_web_no_cambia_la_version_del_programa(client, sup):
    before = ok(sup.get("/plan/version"))
    ok(client.post("/public/requests", json=ASK), 201)
    after = ok(sup.get("/plan/version"))
    assert after["version"] == before["version"] and after["pulse"] > before["pulse"]
