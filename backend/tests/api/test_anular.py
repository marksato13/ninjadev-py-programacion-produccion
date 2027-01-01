"""Anular un pedido: sale del programa y de las áreas, y queda en el registro (pregunta 26)."""

from .conftest import ok
from .test_pedidos import minutes, order


def cancel(client, number, reason="El cliente desistió."):
    return client.post(f"/orders/{number}/cancellation", json={"reason": reason})


def material(client, code):
    return next(m for m in ok(client.get("/stock/materials")) if m["code"] == code)


def test_anular_libera_el_programa_y_no_mueve_a_nadie(sup, pla):
    before = ok(pla.get("/plan"))
    ok(pla.post("/orders", json=order()), 201)
    plan = ok(cancel(sup, "PV-0500"), 201)["plan"]
    assert "PV-0500" not in {o["number"] for o in plan["orders"]}
    for part in ("lines", "blocks", "baseline", "staff", "overtime"):
        assert plan[part] == before[part], part
    assert plan["log"][0]["summary"] == "PV-0500 anulado: 2 O.P.P. salen del programa." and plan["log"][0]["reason"] == "El cliente desistió."


def test_el_hueco_que_deja_lo_puede_usar_otro_pedido(sup, pla):
    first = ok(pla.post("/orders", json=order()), 201)["plan"]
    ok(cancel(sup, "PV-0500"), 201)
    again = order(number="PV-0501")
    for part, key in (("lines", "code"), ("activities", "line")):
        for row in again[part]:
            row[key] = row[key].replace("OPP-05", "OPP-06")
    second = ok(pla.post("/orders", json=again), 201)["plan"]
    where = lambda plan, prefix: sorted((b["name"], b["day"], b["minutes"], b["slot"]["start"]) for b in plan["blocks"] if b["line"].startswith(prefix))  # noqa: E731
    assert where(second, "OPP-06") == where(first, "OPP-05")


def test_se_deshace_y_todo_vuelve_con_sus_reservas(sup, pla, as_role):
    alm = as_role("almacen")
    plan = ok(pla.post("/orders", json=order()), 201)["plan"]
    path = f"/stock/materials/{material(alm, 'ACE-01')['id']}"
    ok(alm.put(f"{path}/needs", json={"line": "OPP-0501", "quantity": 7}))
    reserved = material(alm, "ACE-01")["reserved"]
    done = ok(cancel(sup, "PV-0500"), 201)
    assert material(alm, "ACE-01")["reserved"] == reserved - 7
    back = ok(sup.post(f"/changes/{done['change']}/undo"))["plan"]
    assert minutes(back["blocks"], "OPP-0500") == minutes(plan["blocks"], "OPP-0500")
    assert material(alm, "ACE-01")["reserved"] == reserved


def test_lo_ya_entregado_a_planta_se_sigue_viendo(sup, pla, as_role):
    alm = as_role("almacen")
    ok(pla.post("/orders", json=order()), 201)
    path = f"/stock/materials/{material(alm, 'ACE-01')['id']}"
    ok(alm.post(f"{path}/moves", json={"kind": "entrada", "quantity": 500}), 201)
    ok(alm.put(f"{path}/needs", json={"line": "OPP-0501", "quantity": 7}))
    ok(alm.post(f"{path}/moves", json={"kind": "salida", "quantity": 3, "line": "OPP-0501"}), 201)
    stock, reserved = (material(alm, "ACE-01")[k] for k in ("stock", "reserved"))
    ok(cancel(sup, "PV-0500"), 201)
    after = material(alm, "ACE-01")
    assert after["stock"] == stock and after["reserved"] == reserved - 4
    assert next(n for n in after["needs"] if n["line"] == "OPP-0501")["quantity"] == 3
    assert ok(alm.get(f"{path}/moves"))[0]["line"] == "OPP-0501"
    assert "OPP-0501" not in {l["code"] for l in ok(alm.get("/stock/lines"))}


def test_con_algo_en_almacen_no_se_anula(sup):
    line = next(l for l in ok(sup.get("/plan"))["lines"] if l["deliveries"])
    answer = cancel(sup, line["order"])
    assert answer.status_code == 409 and "ya tiene unidades en almacén" in answer.json()["detail"]


def test_quien_y_cuando_puede_anular(sup, pla, as_role):
    ok(pla.post("/orders", json=order()), 201)
    assert cancel(pla, "PV-0500").status_code == 403 and cancel(as_role("ventas"), "PV-0500").status_code == 403
    assert cancel(sup, "PV-0500", "  ").status_code == 422
    assert cancel(sup, "PV-9999").status_code == 404
    block = next(b["id"] for b in ok(pla.get("/plan"))["blocks"] if b["line"] == "OPP-0500")
    ok(cancel(sup, "PV-0500"), 201)
    assert "se anuló" in cancel(sup, "PV-0500").json()["detail"]
    assert pla.put("/orders/PV-0500", json={"customer": "Otro", "lines": []}).status_code == 409
    assert pla.put(f"/blocks/{block}/progress", json={"pct": 50}).status_code == 409
    assert pla.post("/lines/OPP-0500/deliveries", json={"quantity": 1}).status_code == 404
    assert pla.post("/orders", json=order()).status_code == 409, "el número sigue ocupado"


def test_un_pedido_anulado_desaparece_de_las_areas_sin_romperlas(sup, pla, as_role):
    """Con avance, una espera abierta y una revisión hecha, para pasar por todo lo que lo nombra."""
    ok(pla.post("/orders", json=order()), 201)
    plan = ok(pla.get("/plan"))
    block = next(b["id"] for b in plan["blocks"] if b["line"] == "OPP-0500")
    ok(pla.put(f"/blocks/{block}/progress", json={"pct": 40, "reason": plan["reasons"][0]["id"]}))
    ok(cancel(sup, "PV-0500"), 201)
    ger = as_role("gerencia")
    for path in (
        "/plan", "/stock/materials", "/stock/lines", "/purchases/requests", "/purchases/orders", "/quality/lines", "/quality/inspections", "/quality/issues",
        "/shipping/ready", "/shipping/dispatches", "/shipping/installations", "/management/summary", "/sales/quotes", "/changes",
    ):
        answer = ger.get(path)
        assert answer.status_code == 200, path
        if path != "/changes":
            assert "OPP-0500" not in answer.text, path
