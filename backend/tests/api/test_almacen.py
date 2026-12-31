"""Almacén y Compras: existencias, reservas, requerimientos y órdenes."""

import pytest

from .conftest import ok


@pytest.fixture
def alm(as_role):
    return as_role("almacen")


@pytest.fixture
def com(as_role):
    return as_role("compras")


def material(client, code):
    return next(m for m in ok(client.get("/stock/materials")) if m["code"] == code)


def test_la_existencia_es_la_suma_de_los_movimientos(alm):
    ok(alm.post("/stock/materials", json={"code": "ENS-01", "name": "Material de ensayo", "unit": "kg", "min_stock": 5}), 201)
    path = f"/stock/materials/{material(alm, 'ENS-01')['id']}"
    for body in ({"kind": "entrada", "quantity": 12.5}, {"kind": "salida", "quantity": 2.25}, {"kind": "conteo", "quantity": 9, "note": "Conteo de ensayo"}):
        ok(alm.post(f"{path}/moves", json=body), 201)
    assert material(alm, "ENS-01")["stock"] == 9
    assert [(m["kind"], m["quantity"]) for m in ok(alm.get(f"{path}/moves"))] == [("conteo", -1.25), ("salida", -2.25), ("entrada", 12.5)]
    assert "Hay 9 kg" in alm.post(f"{path}/moves", json={"kind": "salida", "quantity": 9.01}).json()["detail"]
    assert alm.post(f"{path}/moves", json={"kind": "entrada", "quantity": 0}).status_code == 422


def test_un_codigo_no_se_repite_y_la_unidad_no_cambia_con_movimientos(alm):
    assert alm.post("/stock/materials", json={"code": "ace-01", "name": "Otro", "unit": "kg"}).status_code == 409
    item = material(alm, "ACE-01")
    body = {k: item[k] for k in ("code", "name", "unit", "place", "min_stock", "active")}
    assert "unidad" in alm.put(f"/stock/materials/{item['id']}", json=body | {"unit": "kg"}).json()["detail"]
    ok(alm.put(f"/stock/materials/{item['id']}", json=body | {"place": "Estante Z9"}))
    assert material(alm, "ACE-01")["place"] == "Estante Z9"


def test_lo_reservado_para_una_opp_no_sale_para_otra(alm):
    item = material(alm, "FIB-01")
    path = f"/stock/materials/{item['id']}"
    assert (item["stock"], item["reserved"]) == (22, 12)
    assert "10 planchas sin reservar" in alm.post(f"{path}/moves", json={"kind": "salida", "quantity": 11}).json()["detail"]
    ok(alm.post(f"{path}/moves", json={"kind": "salida", "quantity": 10}), 201)
    ok(alm.post(f"{path}/moves", json={"kind": "salida", "quantity": 12, "line": "OPP-0209"}), 201)
    after = material(alm, "FIB-01")
    assert (after["stock"], after["reserved"], after["needs"][0]["issued"]) == (0, 0, 12)


def test_reservar_mas_de_lo_que_hay_dice_cuanto_falta(alm):
    item = material(alm, "PIN-01")
    path = f"/stock/materials/{item['id']}/needs"
    assert item["missing"] == 0
    ok(alm.put(path, json={"line": "OPP-0213", "quantity": 15}))
    assert material(alm, "PIN-01")["missing"] == 15 + item["min_stock"] - item["stock"]
    ok(alm.put(path, json={"line": "OPP-0213", "quantity": 0}))
    assert material(alm, "PIN-01")["needs"] == []
    used = material(alm, "CON-01")
    assert "ya se le entregaron 16" in alm.put(f"/stock/materials/{used['id']}/needs", json={"line": "OPP-0206", "quantity": 10}).json()["detail"]


def order_for(com, code, quantity, **more):
    body = {"supplier": 1, "expected_on": "2026-12-10", "lines": [{"material": material(com, code)["id"], "quantity": quantity, "unit_price": 10.5}]}
    ok(com.post("/purchases/orders", json=body | more), 201)
    return ok(com.get("/purchases/orders"))[0]


def test_del_requerimiento_a_almacen(com):
    """Se pide, se compra, llega en dos partes y entra a almacén."""
    ok(com.post("/purchases/requests", json={"material": material(com, "LAM-02")["id"], "quantity": 25, "needed_by": "2026-12-05"}), 201)
    asked = ok(com.get("/purchases/requests"))[0]
    before = material(com, "LAM-02")
    order = order_for(com, "LAM-02", 25, requests=[asked["id"]])
    assert order["total"] == 262.5
    assert (ok(com.get("/purchases/requests"))[0]["status"], ok(com.get("/purchases/requests"))[0]["order"]) == ("en_orden", order["number"])
    assert material(com, "LAM-02")["incoming"] == before["incoming"] + 25

    path, line = f"/purchases/orders/{order['id']}", order["lines"][0]["id"]
    ok(com.post(f"{path}/receipts", json={"lines": [{"line": line, "quantity": 10}]}), 201)
    assert ok(com.get("/purchases/orders"))[0]["status"] == "parcial"
    assert "faltan por llegar 15" in com.post(f"{path}/receipts", json={"lines": [{"line": line, "quantity": 16}]}).json()["detail"]
    assert "llegó algo" in com.put(f"{path}/status", json={"status": "anulada", "reason": "Ensayo"}).json()["detail"]
    ok(com.post(f"{path}/receipts", json={"lines": [{"line": line, "quantity": 15}]}), 201)

    after = material(com, "LAM-02")
    assert (after["stock"], after["incoming"]) == (before["stock"] + 25, before["incoming"])
    assert ok(com.get("/purchases/orders"))[0]["status"] == "recibida"
    assert ok(com.get("/purchases/requests"))[0]["status"] == "atendido"


def test_anular_devuelve_el_requerimiento_y_cerrar_acepta_lo_que_no_llega(com):
    asked = next(r for r in ok(com.get("/purchases/requests")) if r["code"] == "ACP-01")
    order = order_for(com, "ACP-01", 10, requests=[asked["id"]])
    body = {"supplier": 1, "expected_on": "2026-12-10", "lines": [{"material": asked["material_id"], "quantity": 1, "unit_price": 1}], "requests": [asked["id"]]}
    assert "otra orden" in com.post("/purchases/orders", json=body).json()["detail"]
    assert com.put(f"/purchases/orders/{order['id']}/status", json={"status": "anulada", "reason": ""}).status_code == 422
    ok(com.put(f"/purchases/orders/{order['id']}/status", json={"status": "anulada", "reason": "Sin existencias"}))
    assert next(r for r in ok(com.get("/purchases/requests")) if r["id"] == asked["id"])["status"] == "pendiente"

    partial = next(o for o in ok(com.get("/purchases/orders")) if o["status"] == "parcial")
    ok(com.put(f"/purchases/orders/{partial['id']}/status", json={"status": "recibida", "reason": "Ya no lo fabrican"}))
    assert material(com, "ACE-02")["incoming"] == 0


def test_un_requerimiento_se_rechaza_con_motivo_y_se_recupera(com):
    asked = ok(com.get("/purchases/requests"))[0]
    path = f"/purchases/requests/{asked['id']}/status"
    assert com.put(path, json={"status": "rechazado"}).status_code == 422
    ok(com.put(path, json={"status": "rechazado", "reason": "Hay en otro almacén"}))
    assert "ya cambió" in com.put(path, json={"status": "rechazado", "reason": "Otra vez"}).json()["detail"]
    ok(com.put(path, json={"status": "pendiente"}))


def test_deshacer_un_pedido_con_material_reservado_se_explica(sup, as_role):
    order = {
        "number": "PV-9001", "commercial": "2026-12-18", "lines": [{"code": "OPP-9001", "product": "Señal de ensayo", "quantity": 3, "family": "fibra"}],
        "activities": [{"row": 1, "line": "OPP-9001", "quantity": 3, "area": "gen", "name": "Embalaje", "minutes": 5, "kind": "por_unidad"}],
    }
    saved = ok(sup.post("/orders", json=order), 201)
    alm = as_role("almacen")
    ok(alm.put(f"/stock/materials/{material(alm, 'FER-01')['id']}/needs", json={"line": "OPP-9001", "quantity": 4}))
    sup = as_role("supervision")
    assert "Quita la reserva" in sup.post(f"/changes/{saved['change']}/undo").json()["detail"]


def test_rnf03_cada_area_hace_solo_lo_suyo(as_role, sql):
    alm = as_role("almacen")
    assert alm.post("/purchases/orders", json={}).status_code in (403, 422)
    ok(alm.post("/purchases/suppliers", json={"name": "X"}), 403)
    ok(alm.post("/purchases/requests", json={"material": 1, "quantity": 1}), 201)
    late = next(o for o in ok(alm.get("/purchases/orders")) if o["late"])
    ok(alm.post(f"/purchases/orders/{late['id']}/receipts", json={"lines": [{"line": late["lines"][0]["id"], "quantity": 1}]}), 201)
    com = as_role("compras")
    ok(com.post("/stock/materials/1/moves", json={"kind": "entrada", "quantity": 1}), 403)
    ok(com.post("/purchases/suppliers", json={"name": "Proveedor de ensayo", "contact": "Alguien"}), 201)
    assert not sql("SELECT count(*) FROM change_rows WHERE table_name = 'suppliers'").scalar_one()
    ventas = as_role("ventas")
    for path in ("/stock/materials", "/purchases/orders"):
        ok(ventas.get(path), 403)
