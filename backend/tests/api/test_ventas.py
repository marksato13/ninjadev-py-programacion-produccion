"""Ventas: clientes, cotizaciones y su paso a pedido."""

import pytest

from .conftest import ok

LINES = [{"product": "Señal de ensayo", "quantity": 3, "unit_price": 10.35}, {"product": "Poste de ensayo", "quantity": 1, "unit_price": 0.1}]
QUOTE = {"customer": 1, "valid_until": "2026-12-20", "delivery_days": 5, "lines": LINES}
ORDER = {
    "number": "PV-9001", "customer": "Constructora Ejemplo", "commercial": "2026-12-18",
    "lines": [{"code": "OPP-9001", "product": "Señal de ensayo", "quantity": 3, "family": "fibra"}],
    "activities": [{"row": 1, "line": "OPP-9001", "quantity": 3, "area": "gen", "name": "Embalaje", "minutes": 5, "kind": "por_unidad"}],
}


@pytest.fixture
def ventas(as_role):
    return as_role("ventas")


def last(ventas):
    return ok(ventas.get("/sales/quotes"))[0]


def accepted(ventas) -> dict:
    ok(ventas.post("/sales/quotes", json=QUOTE), 201)
    item = last(ventas)
    for status in ("enviada", "aceptada"):
        ok(ventas.put(f"/sales/quotes/{item['id']}/status", json={"status": status}))
    return item


def test_la_cotizacion_suma_y_guarda_el_impuesto_del_dia(ventas, sql):
    ok(ventas.post("/sales/quotes", json=QUOTE), 201)
    item = last(ventas)
    # 3 × 10,35 + 0,10 = 31,15; el 18 % son 5,607, que se redondea a 5,61.
    assert (item["subtotal"], item["tax"], item["total"]) == (31.15, 5.61, 36.76)
    assert item["status"] == "borrador" and item["number"] == "COT-0005"
    sql("UPDATE settings SET value = '10' WHERE key = 'quote_tax_pct'")
    assert last(ventas)["total"] == 36.76


def test_solo_se_corrige_un_borrador(ventas):
    ok(ventas.post("/sales/quotes", json=QUOTE), 201)
    path = f"/sales/quotes/{last(ventas)['id']}"
    ok(ventas.put(path, json=QUOTE | {"lines": LINES[:1]}))
    assert len(last(ventas)["lines"]) == 1
    ok(ventas.put(f"{path}/status", json={"status": "enviada"}))
    assert "borrador" in ventas.put(path, json=QUOTE).json()["detail"]
    ok(ventas.put(f"{path}/status", json={"status": "borrador"}))
    ok(ventas.put(path, json=QUOTE))


def test_los_estados_no_se_saltan_y_rechazar_pide_motivo(ventas):
    ok(ventas.post("/sales/quotes", json=QUOTE), 201)
    path = f"/sales/quotes/{last(ventas)['id']}/status"
    assert ventas.put(path, json={"status": "aceptada"}).status_code == 409
    ok(ventas.put(path, json={"status": "enviada"}))
    assert ventas.put(path, json={"status": "rechazada"}).status_code == 422
    ok(ventas.put(path, json={"status": "rechazada", "reason": "Eligió otra"}))
    assert last(ventas)["reason"] == "Eligió otra"


def test_una_cotizacion_vencida_no_se_acepta(ventas, sql):
    ok(ventas.post("/sales/quotes", json=QUOTE), 201)
    item = last(ventas)
    ok(ventas.put(f"/sales/quotes/{item['id']}/status", json={"status": "enviada"}))
    sql(f"UPDATE quotes SET created_on = '2026-11-01', valid_until = '2026-11-30' WHERE id = {item['id']}")
    assert last(ventas)["expired"] is True
    assert "venció" in ventas.put(f"/sales/quotes/{item['id']}/status", json={"status": "aceptada"}).json()["detail"]
    assert ventas.post("/sales/quotes", json=QUOTE | {"valid_until": "2026-11-30"}).status_code == 422


def test_cotizar_una_solicitud_la_cierra(ventas):
    ask = next(r for r in ok(ventas.get("/sales/requests")) if r["status"] == "nueva")
    ok(ventas.post("/sales/quotes", json=QUOTE | {"request": ask["id"]}), 201)
    assert next(r for r in ok(ventas.get("/sales/requests")) if r["id"] == ask["id"])["status"] == "cotizada"
    assert ventas.post("/sales/quotes", json=QUOTE | {"request": ask["id"]}).status_code == 409


def test_una_solicitud_de_alguien_nuevo_crea_su_ficha(ventas):
    ask = next(r for r in ok(ventas.get("/sales/requests")) if r["name"] == "Bruno Salas")
    data = {k: v for k, v in QUOTE.items() if k != "customer"} | {"request": ask["id"]}
    assert ventas.post("/sales/quotes", json=data).status_code == 422
    ok(ventas.post("/sales/quotes", json=data | {"new_customer": "Condominio Inventado"}), 201)
    owner = next(c for c in ok(ventas.get("/sales/customers")) if c["name"] == "Condominio Inventado")
    assert [(c["name"], c["phone"]) for c in owner["contacts"]] == [("Bruno Salas", ask["phone"])]
    assert ventas.post("/sales/quotes", json={**data, "request": None, "new_customer": "condominio inventado"}).status_code == 409


def test_rn06_la_cotizacion_aceptada_pasa_a_pedido_una_sola_vez(ventas, pla, sup):
    item = accepted(ventas)
    waiting = next(q for q in ok(pla.get("/sales/ready")) if q["number"] == item["number"])
    assert waiting["lines"][0] == {"product": "Señal de ensayo", "quantity": 3}, "planificación no ve los precios"
    saved = ok(sup.post("/orders", json=ORDER | {"quote": item["number"]}), 201)
    assert (last(ventas)["status"], last(ventas)["order"]) == ("pedido", "PV-9001")
    assert item["number"] not in [q["number"] for q in ok(pla.get("/sales/ready"))]
    again = ORDER | {"number": "PV-9002", "quote": item["number"], "lines": [ORDER["lines"][0] | {"code": "OPP-9002"}], "activities": [ORDER["activities"][0] | {"line": "OPP-9002"}]}
    assert "ya tiene pedido" in sup.post("/orders", json=again).json()["detail"]
    # Deshacer el pedido devuelve la cotización a la lista de espera.
    ok(sup.post(f"/changes/{saved['change']}/undo"))
    assert (last(ventas)["status"], last(ventas)["order"]) == ("aceptada", None)


def test_un_pedido_con_cotizacion_sin_aceptar_no_entra(ventas, sup):
    ok(ventas.post("/sales/quotes", json=QUOTE), 201)
    assert "todavía no" in sup.post("/orders", json=ORDER | {"quote": last(ventas)["number"]}).json()["detail"]
    ok(sup.post("/orders", json=ORDER | {"quote": "COT-DE-FUERA"}), 201)


def test_clientes_y_contactos(ventas, sql):
    ok(ventas.post("/sales/customers", json={"name": "Persona Inventada"}), 201)
    assert ventas.post("/sales/customers", json={"name": "persona inventada"}).status_code == 409
    item = next(c for c in ok(ventas.get("/sales/customers")) if c["name"] == "Persona Inventada")
    path = f"/sales/customers/{item['id']}"
    assert ventas.post(f"{path}/contacts", json={"name": "Alguien"}).status_code == 422
    ok(ventas.post(f"{path}/contacts", json={"name": "Alguien", "phone": "000 000"}), 201)
    contact = next(c for c in ok(ventas.get("/sales/customers")) if c["id"] == item["id"])["contacts"][0]
    assert ventas.delete(f"/sales/customers/1/contacts/{contact['id']}").status_code == 404
    ok(ventas.delete(f"{path}/contacts/{contact['id']}"))
    ok(ventas.put(path, json={"name": "Persona Inventada", "active": False}))
    assert "inactivo" in ventas.post("/sales/quotes", json=QUOTE | {"customer": item["id"]}).json()["detail"]
    assert not sql("SELECT count(*) FROM changes WHERE summary LIKE '%Inventada%'").scalar_one()
    assert not sql("SELECT count(*) FROM change_rows WHERE table_name IN ('customers', 'contacts')").scalar_one()


def test_rnf03_quien_no_es_de_ventas_no_ve_precios(pla, as_role):
    assert pla.post("/sales/quotes", json=QUOTE).status_code == 403
    compras = as_role("compras")
    for path in ("/sales/quotes", "/sales/customers", "/sales/ready"):
        assert compras.get(path).status_code == 403
