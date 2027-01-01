import copy

import pytest

from .conftest import ok

ORDER = {
    "number": "PV-0500", "quote": "COT-1", "customer": "Cliente inventado", "priority": "normal",
    "commercial": "2026-12-18", "planned": "2026-12-16",
    "lines": [
        {"code": "OPP-0500", "product": "Señal en fibra", "quantity": 30, "family": "fibra"},
        {"code": "OPP-0501", "product": "Poste metálico", "quantity": 10, "family": "poste"},
    ],
    "activities": [
        {"row": 2, "line": "OPP-0500", "quantity": 30, "area": "imp", "name": "Impresión", "minutes": 24, "kind": "por_lote"},
        {"row": 3, "line": "OPP-0500", "quantity": 30, "area": "ens", "name": "Pegado", "minutes": 8, "kind": "por_unidad"},
        {"row": 4, "line": "OPP-0501", "quantity": 10, "area": "met", "name": "Corte", "minutes": 20, "kind": "por_unidad"},
    ],
}


def order(**values):
    return copy.deepcopy(ORDER) | values


def minutes(blocks, line):
    return sorted((b["name"], b["minutes"]) for b in blocks if b["line"] == line)


def test_rf02_registrar_un_pedido_lo_deja_programado(pla):
    before = ok(pla.get("/plan"))
    plan = ok(pla.post("/orders", json=order()), 201)["plan"]
    assert plan["version"] > before["version"]
    assert next(o for o in plan["orders"] if o["number"] == "PV-0500")["quote"] == "COT-1"
    lines = {l["code"]: l for l in plan["lines"]}
    assert lines["OPP-0500"]["status"] == "pendiente" and lines["OPP-0500"]["commercial"] == "2026-12-18"
    # RN-01: el lote no se multiplica por la cantidad.
    assert minutes(plan["blocks"], "OPP-0500") == [("Impresión", 24), ("Pegado", 240)]
    assert minutes(plan["baseline"], "OPP-0500") == minutes(plan["blocks"], "OPP-0500")
    old = {b["id"]: b for b in before["blocks"]}
    assert all(b == old[b["id"]] for b in plan["blocks"] if b["id"] in old), "RN-11: no mueve a nadie"
    assert plan["log"][0]["summary"] == "PV-0500 registrado con 2 líneas."


def test_rf02_la_vista_previa_coincide_con_lo_que_se_guarda_y_no_guarda_nada(pla):
    version = ok(pla.get("/plan/version"))["version"]
    data = {k: ORDER[k] for k in ("lines", "activities")}
    preview = ok(pla.post("/orders/preview", json=data))
    assert ok(pla.get("/plan/version"))["version"] == version
    plan = ok(pla.post("/orders", json=order()), 201)["plan"]
    where = lambda bs: sorted((b["line"], b["name"], b["day"], b["minutes"], b["slot"]["start"]) for b in bs)  # noqa: E731
    assert where(preview["blocks"]) == where(b for b in plan["blocks"] if b["line"] in ("OPP-0500", "OPP-0501"))


def test_rn06_un_pedido_o_una_opp_repetidos_se_rechazan(pla):
    assert pla.post("/orders", json=order(number="PV-0407")).json()["detail"] == "PV-0407 ya está registrado."
    repeated = order()
    repeated["lines"][0]["code"] = repeated["activities"][0]["line"] = repeated["activities"][1]["line"] = "OPP-0201"
    response = pla.post("/orders", json=repeated)
    assert response.status_code == 409 and response.json()["detail"] == "OPP-0201 ya existe en otro pedido."


def test_rf03_cada_error_dice_su_linea_y_no_queda_nada_a_medias(pla, sql):
    bad = order()
    bad["activities"][0]["line"] = ""
    bad["activities"][1]["quantity"] = 31
    bad["activities"][2]["area"] = "pintura 2"
    response = pla.post("/orders", json=bad)
    assert response.status_code == 422
    assert [(e["row"], e["field"]) for e in response.json()["errors"]] == [(2, "opp"), (3, "qty"), (4, "area")]
    assert sql("SELECT count(*) FROM customer_orders WHERE number = 'PV-0500'").scalar_one() == 0


def test_rf03_una_opp_sin_actividades_se_rechaza(pla):
    data = order()
    data["activities"].pop()
    response = pla.post("/orders", json=data)
    assert response.status_code == 422 and response.json()["errors"][0]["message"] == "OPP-0501 no tiene actividades en el desglose."


def test_rn07_lo_que_no_cabe_en_las_semanas_programables_se_avisa(pla):
    data = order()
    data["activities"][2]["minutes"] = 9000
    response = pla.post("/orders", json=data)
    assert response.status_code == 409 and "no entran" in response.json()["detail"]


def test_rn11_la_prioridad_alta_solo_la_pone_supervision(pla, sup):
    assert pla.post("/orders", json=order(priority="alta")).status_code == 403
    ok(sup.post("/orders", json=order(priority="alta")), 201)


@pytest.mark.parametrize("change", [{"number": "  "}, {"commercial": "2026-11-01"}, {"lines": []}, {"priority": "urgente"}, {"otro": 1}])
def test_rf02_los_datos_imposibles_se_rechazan(pla, change):
    assert pla.post("/orders", json=order(**change)).status_code == 422


def test_rf15_una_actividad_repetida_usa_la_misma_del_catalogo(pla, sql):
    data = order()
    data["activities"][2]["name"] = "CORTE Y PERFORADO"
    count = "SELECT count(*) FROM activity_types"
    before = sql(count).scalar_one()
    ok(pla.post("/orders", json=data), 201)
    assert sql(count).scalar_one() == before + 1, "solo «Pegado» es nueva"


def test_rn08_y_rf14_culminada_con_parciales_queda_entregada_al_completar(pla):
    """OPP-0198: 100 unidades terminadas y 60 entregadas."""
    def status(plan):
        return next(l for l in plan["lines"] if l["code"] == "OPP-0198")

    assert status(ok(pla.get("/plan")))["status"] == "culminado"
    first = ok(pla.post("/lines/OPP-0198/deliveries", json={"quantity": 30}), 201)["plan"]
    assert status(first)["status"] == "culminado"
    over = pla.post("/lines/OPP-0198/deliveries", json={"quantity": 11})
    assert over.status_code == 409 and over.json()["detail"] == "Faltan 10 por entregar de OPP-0198."
    last = status(ok(pla.post("/lines/OPP-0198/deliveries", json={"quantity": 10}), 201)["plan"])
    assert last["status"] == "entregado" and [d["quantity"] for d in last["deliveries"]] == [60, 30, 10]
    assert pla.post("/lines/OPP-9999/deliveries", json={"quantity": 1}).status_code == 404


def test_rf14_repetir_una_entrega_que_ya_entro_se_rechaza(pla):
    same = {"quantity": 10, "delivered": 60}
    ok(pla.post("/lines/OPP-0198/deliveries", json=same), 201)
    again = pla.post("/lines/OPP-0198/deliveries", json=same)
    assert again.status_code == 409 and "ya lleva 70" in again.json()["detail"]


def test_rn06_un_codigo_con_barra_tambien_se_entrega(pla):
    order = {
        "number": "PV/26", "commercial": "2026-12-18",
        "lines": [{"code": "0215/26", "product": "Poste", "quantity": 2, "family": "poste"}],
        "activities": [{"row": 1, "line": "0215/26", "quantity": 2, "area": "met", "name": "Corte", "minutes": 5, "kind": "por_unidad"}],
    }
    block = next(b for b in ok(pla.post("/orders", json=order), 201)["plan"]["blocks"] if b["line"] == "0215/26")
    ok(pla.put(f"/blocks/{block['id']}/progress", json={"pct": 100}))
    plan = ok(pla.post("/lines/0215%2F26/deliveries", json={"quantity": 2, "delivered": 0}), 201)["plan"]
    assert next(l for l in plan["lines"] if l["code"] == "0215/26")["status"] == "entregado"


def test_rf14_no_se_entrega_mas_de_lo_que_respalda_el_avance(sup, pla, as_role):
    """OPP-0201: 40 pedidas, 20 terminadas y esas 20 ya entregadas."""
    path, more = "/lines/OPP-0201/deliveries", {"quantity": 5}
    line = next(l for l in ok(pla.get("/plan"))["lines"] if l["code"] == "OPP-0201")
    assert line["finished"] == 20 == sum(d["quantity"] for d in line["deliveries"])
    for person in (pla, as_role("almacen")):
        for body in (more, more | {"reason": "Me lo pidieron"}):
            answer = person.post(path, json=body)
            assert answer.status_code == 409 and "pide a supervisión" in answer.json()["detail"]
    for body in (more, more | {"reason": "  "}):
        assert "escribe el motivo" in sup.post(path, json=body).json()["detail"]
    ok(sup.post(path, json=more | {"reason": "El cliente recoge hoy"}), 201)
    change = ok(sup.get("/changes"))["changes"][0]
    assert change["reason"] == "El cliente recoge hoy" and "con autorización: el avance anotado daba para 0" in change["summary"]


def test_rf14_al_anotar_el_avance_se_puede_entregar(pla):
    plan = ok(pla.get("/plan"))
    for block in [b for b in plan["blocks"] if b["line"] == "OPP-0201"]:
        plan = ok(pla.put(f"/blocks/{block['id']}/progress", json={"pct": 100}))["plan"]
    assert next(l for l in plan["lines"] if l["code"] == "OPP-0201")["finished"] == 40
    ok(pla.post("/lines/OPP-0201/deliveries", json={"quantity": 20, "reason": "No hacía falta"}), 201)
    assert ok(pla.get("/changes"))["changes"][0]["reason"] == "", "con avance suficiente no es una excepción"
