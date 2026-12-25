"""Corregir un pedido, feriados, catálogo, cuentas y registro de cambios."""

import pytest

from .conftest import TOMORROW, enter, ok
from .test_pedidos import order


def line(plan, code):
    return next(l for l in plan["lines"] if l["code"] == code)


# ---------- Corregir un pedido ----------


def test_rn07_corregir_un_pedido_guarda_solo_lo_que_cambia_y_no_mueve_el_programa(pla):
    before = ok(pla.get("/plan"))
    data = {"customer": "Cliente inventado", "lines": [{"code": "OPP-0201", "product": "Señal en fibra 70 cm", "commercial": "2026-12-09"}]}
    done = ok(pla.put("/orders/PV-0409", json=data))
    plan = done["plan"]
    changed = line(plan, "OPP-0201")
    assert (changed["product"], changed["commercial"]) == ("Señal en fibra 70 cm", "2026-12-09")
    assert changed["planned"] == line(before, "OPP-0201")["planned"]
    assert line(plan, "OPP-0202") == line(before, "OPP-0202")
    assert next(o for o in plan["orders"] if o["number"] == "PV-0409")["customer"] == "Cliente inventado"
    assert plan["blocks"] == before["blocks"] and plan["baseline"] == before["baseline"]
    assert plan["log"][0]["summary"] == "PV-0409 corregido: cliente, producto de OPP-0201, fecha comercial de OPP-0201 al 09/12/2026."

    undone = ok(pla.post(f"/changes/{done['change']}/undo"))["plan"]
    assert undone["lines"] == before["lines"] and undone["orders"] == before["orders"]


def test_rn06_se_corrige_un_pedido_con_barra_en_el_numero(pla):
    ok(pla.post("/orders", json=order(number="PV/26")), 201)
    plan = ok(pla.put("/orders/PV/26", json={"quote": "COT-9"}))["plan"]
    assert next(o for o in plan["orders"] if o["number"] == "PV/26")["quote"] == "COT-9"


@pytest.mark.parametrize(("number", "data", "status", "text"), [
    ("PV-9999", {"quote": "x"}, 404, "PV-9999"),
    ("PV-0409", {"lines": [{"code": "OPP-0206", "product": "x"}]}, 404, "OPP-0206"),
    ("PV-0409", {"lines": [{"code": "OPP-0201", "commercial": "2026-11-30"}]}, 422, "ya pasó"),
    ("PV-0409", {}, 422, "No hay nada que guardar"),
    ("PV-0409", {"priority": "alta"}, 403, "supervisión"),
    ("PV-0409", {"lines": [{"code": "OPP-0201", "quantity": 9}]}, 422, ""),
])
def test_rn07_una_correccion_que_no_vale_no_guarda_nada(pla, number, data, status, text):
    before = ok(pla.get("/plan"))
    response = pla.put(f"/orders/{number}", json=data)
    assert response.status_code == status and text in str(response.json()["detail"])
    assert ok(pla.get("/plan")) == before


def test_rn11_supervision_pone_y_quita_la_prioridad(sup):
    def priority(plan):
        return next(o for o in plan["orders"] if o["number"] == "PV-0409")["priority"]

    assert priority(ok(sup.put("/orders/PV-0409", json={"priority": "alta"}))["plan"]) == "alta"
    assert priority(ok(sup.put("/orders/PV-0409", json={"priority": "normal"}))["plan"]) == "normal"


# ---------- Feriados ----------


def test_rn09_un_feriado_con_trabajo_se_avisa_y_se_resuelve_reprogramando(sup):
    day = "2026-12-03"
    plan = ok(sup.post("/holidays", json={"day": day, "name": "Inventado"}), 201)["plan"]
    stuck = [b for b in plan["blocks"] if b["day"] == day]
    assert stuck and next(d for d in plan["days"] if d["day"] == day)["periods"] == []
    assert ok(sup.get("/holidays"))[0]["activities"] == len(stuck)

    # Se empieza después del feriado: el trabajo que quedó en él también tiene que salir.
    ask = {"line": "OPP-0205", "day": "2026-12-04", "clock": 480, "overtime_per_person": 0}
    ok(sup.post("/waits/1/close"))
    seen = ok(sup.post("/reschedule/preview", json=ask))
    assert not seen["fecha"]["unplaced"]
    plan = ok(sup.post("/reschedule", json=ask | {"mode": "fecha", "reason": "Feriado", "version": seen["version"]}), 201)["plan"]
    left = [b for b in plan["blocks"] if b["day"] == day]
    waiting = {w["block"] for w in plan["waits"] if not w["closed"]}
    assert all(b["id"] in waiting for b in left)


def test_rn09_solo_supervision_pone_feriados_y_solo_por_delante(sup, pla):
    assert pla.post("/holidays", json={"day": "2026-12-08", "name": "x"}).status_code == 403
    for day, status in (("2026-12-01", 422), ("2026-11-30", 422), ("2026-12-06", 422)):
        assert sup.post("/holidays", json={"day": day, "name": "x"}).status_code == status, day
    ok(sup.post("/holidays", json={"day": "2026-12-08", "name": "Inventado"}), 201)
    assert sup.post("/holidays", json={"day": "2026-12-08", "name": "Otro"}).status_code == 409
    found = ok(pla.get("/holidays"))
    assert [h["day"] for h in found] == ["2026-12-08"]
    assert pla.delete(f"/holidays/{found[0]['id']}").status_code == 403
    days = ok(sup.delete(f"/holidays/{found[0]['id']}"))["plan"]["days"]
    assert next(d for d in days if d["day"] == "2026-12-08")["periods"]
    assert ok(sup.get("/holidays")) == [] and sup.delete("/holidays/999").status_code == 404


def test_rn09_un_feriado_pasado_no_se_quita(sup, sql):
    sql("INSERT INTO holidays (day, name) VALUES ('2026-11-30', 'Inventado')")
    assert sup.delete(f"/holidays/{ok(sup.get('/holidays'))[0]['id']}").status_code == 422


# ---------- Catálogo ----------


def test_rf15_el_codigo_del_catalogo_sirve_para_pegar_el_desglose(pla):
    kind = next(t for t in ok(pla.get("/catalog")) if t["name"] == "Embalaje")
    assert kind["uses"] > 1 and kind["code"] == ""
    plan = ok(pla.put(f"/catalog/{kind['id']}", json={"name": "Embalado", "code": "GEN-01"}))["plan"]
    assert any(b["name"] == "Embalado" for b in plan["blocks"]) and not any(b["name"] == "Embalaje" for b in plan["blocks"])

    row = {"row": 2, "line": "OPP-0500", "quantity": 30, "area": "gen", "name": "gen-01", "minutes": 2, "kind": "por_unidad"}
    data = order(lines=order()["lines"][:1], activities=[row])
    plan = ok(pla.post("/orders", json=data), 201)["plan"]
    assert [b["name"] for b in plan["blocks"] if b["line"] == "OPP-0500"] == ["Embalado"]


def test_rf15_ni_nombre_ni_codigo_se_repiten(pla):
    done = ok(pla.post("/catalog", json={"area": "gen", "name": "Paletizado", "code": "GEN-02"}), 201)
    new = next(t for t in ok(pla.get("/catalog")) if t["name"] == "Paletizado")
    assert (new["area"], new["code"], new["uses"]) == ("gen", "GEN-02", 0)
    assert pla.post("/catalog", json={"area": "gen", "name": "paletizado"}).status_code == 409
    assert pla.post("/catalog", json={"area": "con", "name": "Otra", "code": "gen-02"}).status_code == 409
    assert pla.post("/catalog", json={"area": "zzz", "name": "Otra"}).status_code == 404
    assert pla.put("/catalog/99999", json={"name": "Otra"}).status_code == 404
    ok(pla.post(f"/changes/{done['change']}/undo"))
    assert not any(t["name"] == "Paletizado" for t in ok(pla.get("/catalog")))


# ---------- Cuentas ----------

NEW = {"user": " Turno.Noche ", "name": "Turno noche", "role": "planificacion", "password": "clave-inventada"}


def sign_in(client, user, password):
    return client.post("/session", json={"user": user, "password": password}).status_code


def test_rnf03_supervision_crea_corrige_y_da_de_baja_cuentas(client, sup, pla):
    for method, path in (("GET", "/users"), ("POST", "/users"), ("PUT", "/users/1")):
        body = NEW if method == "POST" else {"name": "x", "role": "supervision"}
        assert pla.request(method, path, json=None if method == "GET" else body).status_code == 403
    assert sup.post("/users", json=NEW | {"password": "corta"}).status_code == 422
    assert sup.post("/users", json=NEW | {"user": "con espacio"}).status_code == 422
    done = ok(sup.post("/users", json=NEW), 201)
    assert sup.post("/users", json=NEW).status_code == 409
    assert sup.post(f"/changes/{done['change']}/undo").status_code == 409, "una cuenta no se deshace"
    account = next(u for u in ok(sup.get("/users")) if u["user"] == "turno.noche")
    assert "password" not in str(account)
    assert sign_in(client, "turno.noche", "clave-inventada") == 200

    base = {"name": "Turno noche", "role": "planificacion"}
    ok(sup.put(f"/users/{account['id']}", json=base | {"password": "otra-inventada"}))
    assert sign_in(client, "turno.noche", "clave-inventada") == 401
    assert sign_in(client, "turno.noche", "otra-inventada") == 200
    ok(sup.put(f"/users/{account['id']}", json=base | {"active": False}))
    assert sign_in(client, "turno.noche", "otra-inventada") == 401


def test_rnf03_siempre_queda_una_cuenta_de_supervision(sup):
    own = next(u for u in ok(sup.get("/users")) if u["user"] == "supervision")
    for data in ({"active": False}, {"role": "planificacion"}, {"password": "otra-inventada"}):
        assert sup.put(f"/users/{own['id']}", json={"name": own["name"], "role": own["role"]} | data).status_code == 409
    ok(sup.put(f"/users/{own['id']}", json={"name": "Jefatura", "role": "supervision"}))
    assert ok(sup.get("/session"))["name"] == "Jefatura"


def test_rnf03_cambiar_la_propia_contrasena_cierra_las_demas_sesiones(client, pla):
    other = enter(client, "planificacion")
    assert pla.put("/session/password", json={"current": "mala", "new": "nueva-inventada"}).status_code == 422
    assert pla.put("/session/password", json={"current": "demo", "new": "corta"}).status_code == 422
    ok(pla.put("/session/password", json={"current": "demo", "new": "nueva-inventada"}))
    ok(pla.get("/session"))
    assert other.get("/session").status_code == 401
    assert sign_in(client, "planificacion", "demo") == 401 and sign_in(client, "planificacion", "nueva-inventada") == 200


def test_rnf03_la_contrasena_actual_no_se_adivina_probando(pla):
    tries = [pla.put("/session/password", json={"current": "mala", "new": "nueva-inventada"}).status_code for _ in range(6)]
    assert tries == [422] * 5 + [429]


# ---------- Registro ----------


def test_rnf03_el_registro_se_lee_entero_por_partes_y_por_tipo(sup, pla):
    ok(pla.put(f"/areas/pin/days/{TOMORROW}/overtime", json={"minutes": 30}))
    ok(sup.put(f"/areas/pin/days/{TOMORROW}/overtime", json={"minutes": 60}))
    ok(sup.post("/areas/pin/staff", json={"people": 3, "valid_from": TOMORROW}), 201)
    first = ok(pla.get("/changes?limit=2"))
    assert [c["kind"] for c in first["changes"]] == ["plantilla", "horas_extra"] and first["more"]
    rest = ok(pla.get(f"/changes?limit=100&before={first['changes'][-1]['id']}"))
    assert rest["changes"][0]["who"] == "Planificacion" and not rest["more"]
    assert [c["kind"] for c in ok(pla.get("/changes?kind=horas_extra"))["changes"]] == ["horas_extra"] * 2
    assert pla.get("/changes?limit=0").status_code == 422
