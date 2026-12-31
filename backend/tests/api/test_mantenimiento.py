"""Mantenimiento y Gerencia: máquinas, órdenes de trabajo y el resumen de todas las áreas."""

from datetime import timedelta

import pytest

from app import clock

from .conftest import ok


@pytest.fixture
def man(as_role):
    return as_role("mantenimiento")


@pytest.fixture
def ger(as_role):
    return as_role("gerencia")


def day(offset):
    return (clock.now().date() + timedelta(days=offset)).isoformat()


def machine(client, code):
    return next(m for m in ok(client.get("/maintenance/machines"))["machines"] if m["code"] == code)


def report(client, code, **extra):
    return client.post("/maintenance/orders", json={
        "machine": machine(client, code)["id"], "kind": "correctivo", "problem": "Falla de ensayo", "stops": True, "planned_on": day(0), **extra,
    })


def test_una_falla_para_la_maquina_hasta_que_se_cierra(man, sup):
    assert not machine(man, "MAQ-01")["stopped"]
    ok(report(sup, "MAQ-01"), 201)
    assert machine(man, "MAQ-01")["stopped"]
    path = f"/maintenance/orders/{ok(man.get('/maintenance/orders'))[0]['id']}/status"
    ok(man.put(path, json={"status": "en_curso"}))
    assert "qué se hizo" in man.put(path, json={"status": "cerrada"}).json()["detail"]
    ok(man.put(path, json={"status": "cerrada", "solution": "Pieza cambiada"}))
    assert not machine(man, "MAQ-01")["stopped"]
    assert man.put(path, json={"status": "anulada", "solution": "Tarde"}).status_code == 409


def test_el_preventivo_se_cuenta_desde_el_ultimo(man):
    before = machine(man, "MAQ-01")
    assert (before["overdue"], before["due_on"]) == (True, day(-5))
    ok(report(man, "MAQ-01", kind="preventivo", stops=False), 201)
    assert "preventivo abierto" in report(man, "MAQ-01", kind="preventivo").json()["detail"]
    ok(man.put(f"/maintenance/orders/{ok(man.get('/maintenance/orders'))[0]['id']}/status", json={"status": "cerrada", "solution": "Hecho"}))
    after = machine(man, "MAQ-01")
    assert (after["overdue"], after["due_on"], after["planned"]) == (False, day(90), None)


def test_una_falla_corregida_no_mueve_el_preventivo(man):
    ok(report(man, "MAQ-01"), 201)
    ok(man.put(f"/maintenance/orders/{ok(man.get('/maintenance/orders'))[0]['id']}/status", json={"status": "cerrada", "solution": "Hecho"}))
    assert machine(man, "MAQ-01")["due_on"] == day(-5)


def test_ficha_de_una_maquina(man):
    assert man.post("/maintenance/machines", json={"code": "maq-01", "name": "Otra"}).status_code == 409
    ok(man.post("/maintenance/machines", json={"code": "ENS-1", "name": "Máquina de ensayo", "area": "met", "every_days": 10}), 201)
    new = machine(man, "ENS-1")
    assert (new["area"], new["due_on"]) == ("met", day(10))
    ok(man.put(f"/maintenance/machines/{new['id']}", json={"code": "ENS-1", "name": "Máquina de ensayo", "active": False}))
    assert machine(man, "ENS-1")["due_on"] is None
    assert "inactiva" in report(man, "ENS-1").json()["detail"]
    assert report(man, "MAQ-01", planned_on=day(-1)).status_code == 422


def test_produccion_avisa_de_fallas_y_no_programa_preventivos(sup, as_role):
    assert report(sup, "MAQ-01", kind="preventivo").status_code == 403
    assert sup.put("/maintenance/orders/3/status", json={"status": "cerrada", "solution": "x"}).status_code == 403
    assert as_role("ventas").get("/maintenance/machines").status_code == 403


def test_gerencia_ve_todas_las_areas_con_el_mismo_corte(ger):
    s = ok(ger.get("/management/summary"))
    assert s["sales"] == {"requests_new": 2, "quotes_waiting": 1, "quotes_amount": 1146.0, "won": 1, "lost": 1}
    assert (s["supply"]["missing"], s["supply"]["requests_pending"]) == (sum(m["missing"] > 0 for m in ok(ger.get("/stock/materials"))), 2)
    assert s["quality"] == {"reviewed": 80, "passed": 75, "issues_open": 1}
    assert s["shipping"] == {"open": 1, "late": 0, "delivered": 1, "on_time": 1, "installations_open": 1}
    assert s["maintenance"] == {"total": 6, "stopped": 1, "overdue": 1}
    first = next(o for o in s["orders"] if o["order"] == "PV-0407")
    assert (first["units"], first["approved"], first["stored"], first["delivered"]) == (100, 55, 60, 40)
    assert [o["commercial"] for o in s["orders"]] == sorted(o["commercial"] for o in s["orders"])


def test_el_plazo_solo_cambia_lo_que_se_cuenta_por_dias(ger):
    short, long = ok(ger.get("/management/summary?days=1")), ok(ger.get("/management/summary?days=30"))
    assert short["quality"]["reviewed"] < long["quality"]["reviewed"]
    assert short["sales"] == long["sales"] and short["orders"] == long["orders"]
    assert ger.get("/management/summary?days=0").status_code == 422


def test_el_resumen_es_solo_para_gerencia(sup, pla):
    assert sup.get("/management/summary").status_code == 403
    assert pla.get("/management/summary").status_code == 403
