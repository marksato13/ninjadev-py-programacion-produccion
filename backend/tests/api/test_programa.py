from collections import Counter

import pytest
from sqlalchemy.orm import Session

from app import demo
from app.errors import RuleError

from .conftest import TOMORROW, find, ok

ASK = {"line": "OPP-0208", "day": TOMORROW, "clock": 480, "overtime_per_person": 150}


def confirm(client, mode="primero", **values):
    version = ok(client.get("/plan/version"))["version"]
    return client.post("/reschedule", json=ASK | {"mode": mode, "reason": "Prueba", "version": version} | values)


def work(plan):
    total = Counter()
    for b in plan["blocks"]:
        total[b["activity"]] += b["minutes"]
    return total


def content(plan):
    return {k: v for k, v in plan.items() if k not in ("version", "log")}


def test_rf05_la_vista_previa_no_guarda_y_coincide_con_lo_confirmado(sup):
    before = ok(sup.get("/plan"))
    sims = ok(sup.post("/reschedule/preview", json=ASK))
    assert ok(sup.get("/plan")) == before
    plan = ok(confirm(sup), 201)["plan"]
    where = lambda bs: sorted((b["activity"], b["day"], b["minutes"], b["slot"]["start"], b["slot"]["end"]) for b in bs)  # noqa: E731
    assert where(plan["blocks"]) == where(sims["primero"]["blocks"])
    assert plan["baseline"] == before["baseline"], "RN-13: el plan original no cambia"
    assert work(plan) == work(before)


def test_rf05_queda_escrito_quien_cuando_y_por_que(sup, sql):
    plan = ok(confirm(sup, reason="Lo pidió el cliente"), 201)["plan"]
    assert plan["log"][0]["who"] == "Supervision" and plan["log"][0]["reason"] == "Lo pidió el cliente"
    assert sql("SELECT mode, starts_on::text, starts_at, moved FROM reschedules").one() == ("primero", TOMORROW, 480, 10)


def test_rn13_lo_ya_ejecutado_no_cambia(sup):
    before = {b["id"]: b for b in ok(sup.get("/plan"))["blocks"] if b["day"] <= "2026-12-01"}
    plan = ok(confirm(sup), 201)["plan"]
    after = {b["id"]: b for b in plan["blocks"]}
    for id, b in before.items():
        assert after[id]["day"] == b["day"] and after[id]["slot"] == b["slot"]


def test_rn11_planificacion_corre_su_fecha_pero_no_da_prioridad(pla):
    for mode in ("primero", "extra"):
        assert confirm(pla, mode).status_code == 403
    plan = ok(confirm(pla, "fecha"), 201)["plan"]
    assert next(l for l in plan["lines"] if l["code"] == "OPP-0208")["planned"] == "2026-12-05"


def test_rn05_poner_primero_da_prioridad_alta_al_pedido(sup):
    plan = ok(confirm(sup, line="OPP-0205"), 201)["plan"]
    assert next(o for o in plan["orders"] if o["number"] == "PV-0410")["priority"] == "alta"


def test_rnf04_no_se_confirma_sobre_un_programa_que_ya_cambio(sup, pla):
    version = ok(sup.get("/plan/version"))["version"]
    ok(pla.put(f"/areas/con/days/{TOMORROW}/present", json={"people": 2}))
    response = confirm(sup, version=version)
    assert response.status_code == 409 and "cambió mientras" in response.json()["detail"]


@pytest.mark.parametrize("change", [{"day": "2026-12-01"}, {"day": "2026-12-06"}, {"day": "2027-12-06"}])
def test_rf05_solo_rige_desde_un_dia_futuro_que_se_trabaja(sup, change):
    assert sup.post("/reschedule/preview", json=ASK | change).status_code == 422
    assert confirm(sup, **change).status_code == 422


def test_rf05_el_motivo_es_obligatorio_y_la_orden_tiene_que_existir(sup):
    assert confirm(sup, reason="  ").status_code == 422
    assert confirm(sup, line="OPP-9999").status_code == 404


def test_rnf03_deshacer_devuelve_el_programa_exacto(sup):
    before = ok(sup.get("/plan"))
    for change in (
        lambda: confirm(sup, "extra"),
        lambda: sup.post("/lines/OPP-0206/deliveries", json={"quantity": 5, "reason": "Urgente"}),
        lambda: sup.put("/blocks/1/progress", json={"pct": 40, "minutes": 12.5, "reason": 1}),
    ):
        done = change()
        assert done.status_code in (200, 201), done.text
        assert content(done.json()["plan"]) != content(before)
        undone = ok(sup.post(f"/changes/{done.json()['change']}/undo"))["plan"]
        assert content(undone) == content(before)


def test_rnf03_solo_deshace_quien_lo_hizo_y_si_nadie_cambio_nada_despues(sup, pla):
    first = ok(pla.put(f"/areas/con/days/{TOMORROW}/present", json={"people": 2}))["change"]
    assert sup.post(f"/changes/{first}/undo").status_code == 403
    ok(sup.put(f"/areas/met/days/{TOMORROW}/present", json={"people": 2}))
    assert pla.post(f"/changes/{first}/undo").status_code == 409


def test_rn10_y_rf18_un_cambio_de_plantilla_no_altera_los_dias_anteriores(sup, pla):
    data = {"people": 6, "valid_from": "2026-12-03"}
    assert pla.post("/areas/con/staff", json=data).status_code == 403
    before = ok(sup.get("/plan"))
    plan = ok(sup.post("/areas/con/staff", json=data), 201)["plan"]
    staff = {c["day"]: c["value"] for c in plan["staff"] if c["area"] == "con"}
    assert (staff["2026-12-01"], staff[TOMORROW], staff["2026-12-03"], staff["2026-12-11"]) == (4, 4, 6, 6)
    assert [b for b in plan["blocks"] if b["day"] <= TOMORROW] == [b for b in before["blocks"] if b["day"] <= TOMORROW]
    assert sup.post("/areas/con/staff", json=data | {"valid_from": "2026-11-30"}).status_code == 422


def test_rf18_una_ausencia_de_un_dia_no_cambia_la_plantilla(pla):
    plan = ok(pla.put(f"/areas/con/days/{TOMORROW}/present", json={"people": 3}))["plan"]
    assert plan["present"] == [{"area": "con", "day": TOMORROW, "value": 3}]
    assert pla.put(f"/areas/con/days/{TOMORROW}/present", json={"people": 5}).status_code == 422
    assert pla.put("/areas/con/days/2026-12-01/present", json={"people": 3}).status_code == 422
    assert ok(pla.put(f"/areas/con/days/{TOMORROW}/present", json={"people": 4}))["plan"]["present"] == []


def test_rf06_mas_personas_acortan_el_horario(pla):
    block = find(ok(pla.get("/plan")), "OPP-0207", "Vaciado, segundo lote")
    length = lambda b: b["slot"]["end"] - b["slot"]["start"]  # noqa: E731
    assert length(block) == 270
    plan = ok(pla.put(f"/blocks/{block['id']}/people", json={"people": 3}))["plan"]
    assert length(find(plan, "OPP-0207", "Vaciado, segundo lote")) == 180
    assert pla.put(f"/blocks/{block['id']}/people", json={"people": 5}).status_code == 422
    assert pla.put("/blocks/9999/people", json={"people": 1}).status_code == 404


def test_rf19_sin_minutos_nuevos_se_conservan_los_anteriores(pla):
    block = find(ok(pla.get("/plan")), "OPP-0205", "Laminado de piezas")["id"]
    ok(pla.put(f"/blocks/{block}/progress", json={"pct": 60, "minutes": 12.5}))
    plan = ok(pla.put(f"/blocks/{block}/progress", json={"pct": 75}))["plan"]
    assert next(p for p in plan["progress"] if p["block"] == block) == {"block": block, "pct": 75, "minutes": 12.5}


def test_rf10_y_rn04_la_espera_se_cierra_al_terminar_y_cuenta_el_tiempo_muerto(pla, monkeypatch):
    block = find(ok(pla.get("/plan")), "OPP-0205", "Laminado de piezas")["id"]
    plan = ok(pla.put(f"/blocks/{block}/progress", json={"pct": 60, "reason": 1}))["plan"]
    wait = next(w for w in plan["waits"] if w["block"] == block)
    assert wait["closed"] is None and wait["lost_minutes"] is None
    monkeypatch.setenv("APP_NOW", "2026-12-02T09:00")
    plan = ok(pla.put(f"/blocks/{block}/progress", json={"pct": 100, "reason": 1}))["plan"]
    wait = next(w for w in plan["waits"] if w["block"] == block)
    assert wait["closed"] == "2026-12-02" and wait["lost_minutes"] == 140 + 60


def test_rf10_abrir_y_cerrar_una_espera(pla):
    block = int(find(ok(pla.get("/plan")), "OPP-0206", "Rotulado")["id"])
    other = {"block": block, "reason": 6, "detail": "", "expected": TOMORROW}
    assert pla.post("/waits", json=other).json()["detail"] == "Explica el motivo."
    plan = ok(pla.post("/waits", json=other | {"detail": "Falta la plantilla"}), 201)["plan"]
    assert pla.post("/waits", json=other | {"reason": 1}).status_code == 409
    wait = next(w for w in plan["waits"] if w["block"] == str(block))["id"]
    ok(pla.post(f"/waits/{wait}/close"))
    assert pla.post(f"/waits/{wait}/close").status_code == 409


def test_rn08_el_estado_sigue_al_avance(pla):
    plan = ok(pla.get("/plan"))
    status = lambda p: next(l["status"] for l in p["lines"] if l["code"] == "OPP-0211")  # noqa: E731
    blocks = [b["id"] for b in plan["blocks"] if b["line"] == "OPP-0211"]
    seen = [status(plan)]
    for block in blocks:
        seen.append(status(ok(pla.put(f"/blocks/{block}/progress", json={"pct": 100}))["plan"]))
    assert seen == ["pendiente", *["en_proceso"] * (len(blocks) - 1), "culminado"]


def test_rn09_un_feriado_deja_de_ser_dia_de_trabajo(pla, sql):
    sql("INSERT INTO holidays (day, name) VALUES ('2026-12-14', 'Inventado')")
    days = {d["day"]: d for d in ok(pla.get("/plan"))["days"]}
    assert "2026-12-14" not in days and "2026-12-13" not in days and "2026-12-15" in days


def test_rn09_las_horas_extra_se_guardan_aparte(pla):
    plan = ok(pla.put("/areas/pin/days/2026-12-03/overtime", json={"minutes": 660}))["plan"]
    assert plan["overtime"] == [{"area": "pin", "day": "2026-12-03", "value": 660}]
    assert pla.put("/areas/pin/days/2026-12-03/overtime", json={"minutes": 2000}).status_code == 422


def test_el_ejemplo_se_restaura_y_nunca_borra_pedidos_reales(sup, pla, sql, connection, now):
    assert pla.post("/demo/reset").status_code == 403
    ok(sup.post("/lines/OPP-0206/deliveries", json={"quantity": 5, "reason": "Urgente"}), 201)
    before = ok(sup.get("/plan/version"))["version"]
    plan = ok(sup.post("/demo/reset"))["plan"]
    assert plan["version"] > before
    assert next(l for l in plan["lines"] if l["code"] == "OPP-0206")["deliveries"] == []
    sql("INSERT INTO customer_orders (number, commercial_date, planned_date) VALUES ('PV-9001', '2026-12-10', '2026-12-10')")
    with Session(connection, join_transaction_mode="create_savepoint") as session, pytest.raises(RuleError):
        demo.seed(session, now)
    sql("DELETE FROM settings WHERE key = 'demo'")
    assert sup.post("/demo/reset").status_code == 404


def test_rn12_el_plan_original_solo_trae_ordenes_que_se_estan_viendo(sup, sql, monkeypatch):
    """Lo entregado antes de tiempo sale de la vista también en el plan original."""
    ok(sup.post("/lines/OPP-0201/deliveries", json={"quantity": 20, "reason": "Urgente"}), 201)
    sql("UPDATE baseline_blocks SET day = '2026-12-08' WHERE activity_id IN "
        "(SELECT a.id FROM activities a JOIN order_lines l ON l.id = a.line_id WHERE l.code = 'OPP-0201')")
    sql("UPDATE order_lines SET status = 'entregado'")
    monkeypatch.setenv("APP_NOW", "2026-12-07T09:00")
    plan = ok(sup.get("/plan"))
    lines = {l["code"] for l in plan["lines"]}
    assert "OPP-0201" not in lines
    assert {b["line"] for b in plan["baseline"]} <= lines


@pytest.mark.parametrize("moment", ["2026-12-05T11:00", "2026-12-06T10:00", "2026-12-07T06:00", "2027-02-10T09:00"])
def test_el_programa_se_abre_cualquier_dia_y_a_cualquier_hora(sup, monkeypatch, moment):
    """Sábado, domingo, lunes antes de abrir y dos meses después con trabajo sin terminar."""
    monkeypatch.setenv("APP_NOW", moment)
    plan = ok(sup.get("/plan"))
    assert any(d["day"] == moment[:10] for d in plan["days"])
    assert any(d["week"] == 0 for d in plan["days"]) and any(d["week"] == 1 for d in plan["days"])
    assert {b["day"] for b in plan["blocks"]} <= {d["day"] for d in plan["days"]}


def test_rf08_guardar_solo_una_cosa_no_pisa_lo_que_guardo_otra_persona(sup, pla):
    block = next(b["id"] for b in ok(sup.get("/plan"))["blocks"] if b["line"] == "OPP-0207" and b["name"] == "Vaciado, segundo lote")
    progress = lambda plan: next(p["pct"] for p in plan["progress"] if p["block"] == block)
    waiting = lambda plan: [w["reason"] for w in plan["waits"] if w["block"] == block and w["closed"] is None]
    ok(pla.put(f"/blocks/{block}/progress", json={"pct": 50, "reason": 1}))
    plan = ok(sup.put(f"/blocks/{block}/progress", json={"pct": 75}))["plan"]
    assert (progress(plan), waiting(plan)) == (75, [1])
    plan = ok(pla.put(f"/blocks/{block}/progress", json={"reason": 2}))["plan"]
    assert (progress(plan), waiting(plan)) == (75, [2])
    plan = ok(pla.put(f"/blocks/{block}/progress", json={"reason": None}))["plan"]
    assert (progress(plan), waiting(plan)) == (75, [])
