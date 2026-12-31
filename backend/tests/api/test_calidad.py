"""Calidad y Despacho: inspecciones, no conformidades, salidas e instalaciones. El reloj de la prueba es el de conftest."""

from datetime import timedelta

import pytest

from app import clock

from .conftest import ok


@pytest.fixture
def cal(as_role):
    return as_role("calidad")


@pytest.fixture
def ins(as_role):
    return as_role("instalaciones")


def day(offset):
    return (clock.now().date() + timedelta(days=offset)).isoformat()


def line(client, code):
    return next(l for l in ok(client.get("/quality/lines")) if l["code"] == code)


def results(client, code, *, failed=0):
    """Todos los puntos de la O.P.P.; los primeros `failed` no cumplen."""
    family = line(client, code)["family"]
    items = [c["id"] for c in ok(client.get("/quality/checklist"))["items"] if c["active"] and c["family"] in (None, family)]
    return [{"item": i, "ok": n >= failed} for n, i in enumerate(items)]


def inspect(client, code, quantity, passed, **extra):
    failed = 1 if passed < quantity else 0
    return client.post("/quality/inspections", json={"line": code, "quantity": quantity, "passed": passed, "results": results(client, code, failed=failed), **extra})


def ready(client, order):
    found = next((o for o in ok(client.get("/shipping/ready")) if o["order"] == order), None)
    return {l["code"]: l["ready"] for l in found["lines"]} if found else {}


PLACE = {"address": "Calle de ensayo 1", "receiver": "Persona de ensayo"}


def test_una_inspeccion_suma_lo_aprobado_y_abre_una_no_conformidad(cal):
    before = line(cal, "OPP-0198")
    assert (before["approved"], before["open"], before["pending"]) == (55, 2, 43)
    ok(inspect(cal, "OPP-0198", 10, 7, problem="Rebaba de ensayo"), 201)
    after = line(cal, "OPP-0198")
    assert (after["approved"], after["open"], after["pending"]) == (62, 5, 33)
    issue, found = ok(cal.get("/quality/issues"))[0], ok(cal.get("/quality/inspections"))[0]
    assert (issue["line"], issue["quantity"], issue["problem"], issue["outcome"]) == ("OPP-0198", 3, "Rebaba de ensayo", None)
    assert found["issue"] == issue["number"] and [r["ok"] for r in found["results"]].count(False) == 1


def test_una_inspeccion_no_se_contradice(cal):
    assert "quedan 43" in inspect(cal, "OPP-0198", 44, 44).json()["detail"]
    assert "no pasan" in inspect(cal, "OPP-0198", 5, 4).json()["detail"]
    assert inspect(cal, "OPP-0198", 5, 6).status_code == 422
    assert "todavía no empieza" in inspect(cal, "OPP-0211", 1, 1).json()["detail"]
    body = {"line": "OPP-0198", "quantity": 5, "passed": 5}
    assert "alguna unidad" in cal.post("/quality/inspections", json=body | {"results": results(cal, "OPP-0198", failed=1)}).json()["detail"]
    assert cal.post("/quality/inspections", json=body | {"results": results(cal, "OPP-0198")[1:]}).status_code == 409
    assert line(cal, "OPP-0198")["approved"] == 55


@pytest.mark.parametrize(("outcome", "approved", "pending"), [("aceptado", 57, 43), ("reparado", 55, 45), ("descartado", 55, 45)])
def test_cerrar_una_no_conformidad(cal, outcome, approved, pending):
    issue = next(n for n in ok(cal.get("/quality/issues")) if n["outcome"] is None)
    path = f"/quality/issues/{issue['id']}/outcome"
    ok(cal.put(path, json={"outcome": outcome, "resolution": "Decisión de ensayo"}))
    after = line(cal, "OPP-0198")
    assert (after["approved"], after["open"], after["pending"]) == (approved, 0, pending)
    assert "ya está cerrada" in cal.put(path, json={"outcome": "aceptado", "resolution": "Otra"}).json()["detail"]


def test_la_lista_cambia_y_lo_revisado_no(cal):
    item = ok(cal.get("/quality/checklist"))["items"][0]
    assert cal.post("/quality/checklist", json={"text": item["text"].upper()}).status_code == 409
    ok(cal.put(f"/quality/checklist/{item['id']}", json={"text": "Punto de ensayo", "active": False}))
    assert item["text"] in [r["text"] for r in ok(cal.get("/quality/inspections"))[0]["results"]]
    ok(inspect(cal, "OPP-0198", 1, 1), 201)
    assert "Punto de ensayo" not in [r["text"] for r in ok(cal.get("/quality/inspections"))[0]["results"]]


def test_solo_sale_lo_aprobado_que_esta_en_almacen(cal, ins):
    assert ready(ins, "PV-0407") == {"OPP-0198": 15}
    ok(inspect(cal, "OPP-0198", 20, 20), 201)
    assert ready(ins, "PV-0407") == {"OPP-0198": 20}, "aprobadas 75, pero en almacén hay 60 y 40 ya salieron"
    body = PLACE | {"order": "PV-0407", "planned_on": day(1), "lines": [{"line": "OPP-0198", "quantity": 21}]}
    assert "pueden salir 20" in ins.post("/shipping/dispatches", json=body).json()["detail"]
    ok(ins.post("/shipping/dispatches", json=body | {"lines": [{"line": "OPP-0198", "quantity": 20}]}), 201)
    assert ready(ins, "PV-0407") == {}
    assert "no es de" in ins.post("/shipping/dispatches", json=body | {"lines": [{"line": "OPP-0201", "quantity": 1}]}).json()["detail"]


def test_un_despacho_sale_se_entrega_y_se_anula(ins):
    item = next(d for d in ok(ins.get("/shipping/dispatches")) if d["status"] == "programado")
    path = f"/shipping/dispatches/{item['id']}"
    assert ready(ins, "PV-0409")["OPP-0201"] == 8
    ok(ins.put(path, json=PLACE | {"planned_on": day(3)}))
    assert ins.put(f"{path}/status", json={"status": "entregado", "text": "Alguien"}).status_code == 409
    ok(ins.put(f"{path}/status", json={"status": "en_ruta"}))
    assert ins.put(path, json=PLACE | {"planned_on": day(4)}).status_code == 409
    assert "quién recibió" in ins.put(f"{path}/status", json={"status": "entregado"}).json()["detail"]
    assert "por qué" in ins.put(f"{path}/status", json={"status": "anulado"}).json()["detail"]
    ok(ins.put(f"{path}/status", json={"status": "anulado", "text": "El cliente no estaba"}))
    assert ready(ins, "PV-0409")["OPP-0201"] == 20, "lo anulado vuelve a poder salir"


def test_no_sale_lo_que_almacen_ya_no_tiene(cal, ins, sup):
    """La entrega a almacén se deshizo después de programar la salida."""
    ok(inspect(cal, "OPP-0198", 40, 40), 201)
    stored = ok(sup.post("/lines/OPP-0198/deliveries", json={"quantity": 40}), 201)
    ok(ins.post("/shipping/dispatches", json=PLACE | {"order": "PV-0407", "planned_on": day(0), "lines": [{"line": "OPP-0198", "quantity": 50}]}), 201)
    ok(sup.post(f"/changes/{stored['change']}/undo"))
    item = ok(ins.get("/shipping/dispatches"))[0]
    assert "OPP-0198 ya no tiene" in ins.put(f"/shipping/dispatches/{item['id']}/status", json={"status": "en_ruta"}).json()["detail"]


def test_una_cuadrilla_no_esta_en_dos_obras(ins):
    teams = {c["name"]: c["id"] for c in ok(ins.get("/shipping/crews"))}
    planned = next(d for d in ok(ins.get("/shipping/dispatches")) if d["status"] == "programado")
    body = {"dispatch": planned["id"], "crew": teams["Cuadrilla 1"], "starts_on": day(2), "ends_on": day(3)}
    assert "ya tiene INS-0001" in ins.post("/shipping/installations", json=body).json()["detail"]
    assert "llega después" in ins.post("/shipping/installations", json=body | {"crew": teams["Cuadrilla 2"], "starts_on": day(0)}).json()["detail"]
    ok(ins.post("/shipping/installations", json=body | {"crew": teams["Cuadrilla 2"]}), 201)
    new = ok(ins.get("/shipping/installations"))[0]
    assert f"ya tiene {new['number']}" in ins.post("/shipping/installations", json=body | {"crew": teams["Cuadrilla 2"], "starts_on": day(9), "ends_on": day(9)}).json()["detail"]
    ok(ins.put(f"/shipping/installations/{new['id']}", json={"crew": teams["Cuadrilla 1"], "starts_on": day(3), "ends_on": day(3)}))


def test_instalar_solo_lo_entregado_y_cerrar_con_conformidad(ins):
    planned = next(d for d in ok(ins.get("/shipping/dispatches")) if d["status"] == "programado")
    ok(ins.post("/shipping/installations", json={"dispatch": planned["id"], "crew": 2, "starts_on": day(2), "ends_on": day(2)}), 201)
    new = ok(ins.get("/shipping/installations"))[0]["id"]
    assert "todavía no se entrega" in ins.put(f"/shipping/installations/{new}/status", json={"status": "en_curso"}).json()["detail"]
    assert "Anúlala primero" in ins.put(f"/shipping/dispatches/{planned['id']}/status", json={"status": "anulado", "text": "Ensayo"}).json()["detail"]
    assert "conformidad" in ins.put("/shipping/installations/1/status", json={"status": "terminada"}).json()["detail"]
    ok(ins.put("/shipping/installations/1/status", json={"status": "terminada", "text": "Persona de ensayo"}))
    first = next(i for i in ok(ins.get("/shipping/installations")) if i["id"] == 1)
    assert (first["status"], first["finished_on"], first["accepted_by"]) == ("terminada", day(0), "Persona de ensayo")


def test_el_registro_no_lleva_nombres_de_quien_recibe(ins, sup):
    item = next(d for d in ok(ins.get("/shipping/dispatches")) if d["status"] == "programado")
    for body in ({"status": "en_ruta"}, {"status": "entregado", "text": "Nombre Reservado"}):
        ok(ins.put(f"/shipping/dispatches/{item['id']}/status", json=body))
    assert "Nombre Reservado" not in sup.get("/changes").text


def test_cada_cargo_ve_lo_suyo(as_role, cal, ins):
    assert cal.post("/shipping/crews", json={"name": "X"}).status_code == 403
    assert ins.post("/quality/checklist", json={"text": "X"}).status_code == 403
    assert as_role("ventas").post("/quality/checklist", json={"text": "X"}).status_code == 403
