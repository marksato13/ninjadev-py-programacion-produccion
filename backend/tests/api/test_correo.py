from datetime import datetime

import pytest
from sqlalchemy.orm import Session

from app import clock, tareas

from .conftest import TOMORROW, ok
from .test_pedidos import order


@pytest.fixture
def inbox(pla):
    ok(pla.post("/mails/sample"))
    return {m["subject"]: m for m in ok(pla.get("/mails"))["inbound"]}


def test_los_correos_de_ejemplo_llegan_una_vez_y_no_guardan_ningun_pedido(pla):
    before = ok(pla.get("/plan"))
    plan = ok(pla.post("/mails/sample"))["plan"]
    assert plan["version"] > before["version"] and plan["orders"] == before["orders"]
    assert pla.post("/mails/sample").status_code == 409
    mails = ok(pla.get("/mails"))["inbound"]
    assert sorted((m["read_with"], m["status"], bool(m["draft"])) for m in mails) == [
        ("ia", "pendiente", True), ("nada", "pendiente", False), ("tabla", "pendiente", True)]


def test_rf02_el_correo_queda_registrado_con_su_pedido_y_vuelve_si_se_deshace(pla, inbox):
    mail = inbox["Pedido PV-0501 con desglose"]["id"]
    status = lambda: next(m for m in ok(pla.get("/mails"))["inbound"] if m["id"] == mail)  # noqa: E731
    change = ok(pla.post("/orders", json=order(mail=mail)), 201)["change"]
    assert (status()["status"], status()["order"]) == ("registrado", "PV-0500")
    again = pla.post("/orders", json=order(number="PV-0600", mail=mail))
    assert again.status_code == 409 and "PV-0500" in again.json()["detail"]
    assert pla.put(f"/mails/{mail}", json={"discarded": True}).status_code == 409
    ok(pla.post(f"/changes/{change}/undo"))
    assert (status()["status"], status()["order"]) == ("pendiente", None)


def test_si_el_pedido_se_rechaza_el_correo_sigue_pendiente(pla, inbox):
    mail = inbox["Pedido urgente para obra"]["id"]
    assert pla.post("/orders", json=order(number="PV-0407", mail=mail)).status_code == 409
    assert {m["status"] for m in ok(pla.get("/mails"))["inbound"]} == {"pendiente"}
    assert pla.post("/orders", json=order(mail=99999)).status_code == 404


def test_un_correo_se_descarta_y_se_recupera(pla, inbox):
    mail = inbox["Consulta sobre horario de recepción"]["id"]
    for discarded, status in ((True, "descartado"), (False, "pendiente")):
        ok(pla.put(f"/mails/{mail}", json={"discarded": discarded}))
        assert next(m for m in ok(pla.get("/mails"))["inbound"] if m["id"] == mail)["status"] == status


def test_rnf03_el_registro_dice_que_llegaron_correos_pero_no_guarda_su_texto(pla, inbox, sql):
    assert ok(pla.get("/changes?kind=correo"))["changes"][0]["summary"] == "Llegaron 3 correos."
    assert sql("SELECT count(*) FROM change_rows WHERE table_name LIKE '%mails'").scalar() == 0


def test_en_una_base_real_no_hay_correos_de_ejemplo(pla, sql):
    sql("DELETE FROM settings WHERE key = 'demo'")
    assert pla.post("/mails/sample").status_code == 404


def test_rf17_la_hoja_lleva_el_trabajo_de_manana_con_su_horario(pla):
    ok(pla.post("/mails/prepare", json={"kind": "hoja"}))
    ok(pla.post("/mails/prepare", json={"kind": "hoja"}))
    (sheet,) = ok(pla.get("/mails"))["outbound"]
    assert sheet["day"] == TOMORROW and sheet["subject"] == "Trabajo del miércoles 02/12/2026"
    blocks = [b for b in ok(pla.get("/plan"))["blocks"] if b["day"] == TOMORROW]
    assert sum(" pers." in line for line in sheet["body"].split("\n")) == len(blocks)
    # Los mismos horarios que la pantalla: con refrigerio en medio y lo que no termina en el turno.
    assert "\n08:00 a 11:30: OPP-0206, Vaciado, tercer lote, 2 pers." in sheet["body"]
    assert "\n11:30 a 16:30: OPP-0206, Desmoldado, lote 2, 1 pers." in sheet["body"]
    assert "\nDesde 12:30, no termina: OPP-0206, Pulido, lote 2, 1 pers." in sheet["body"]


def text(user, kind: str) -> str:
    ok(user.post("/mails/prepare", json={"kind": kind}))
    return next(m for m in ok(user.get("/mails"))["outbound"] if m["kind"] == kind)["body"]


def test_rf09_el_aviso_dice_lo_mismo_que_las_pantallas(pla):
    body = text(pla, "riesgos")
    heads = [line for line in body.split("\n") if line.isupper() and not line.startswith("O.P.P.")]
    assert heads == ["NO CABE", "EN ESPERA", "ATRASADO", "DÓNDE NO CABE EL TRABAJO"]
    # Las mismas que `frontend/lib/plan.test.ts` saca de la misma base de ejemplo.
    codes = [line[:8] for line in body.split("\n") if line.startswith("OPP-")]
    assert codes == ["OPP-0203", "OPP-0208", "OPP-0212", "OPP-0210", "OPP-0211", "OPP-0202", "OPP-0205"]
    assert body.startswith("7 O.P.P. por atender, martes 01/12\nCorte: 01/12/2026 a las 15:40.")
    assert "\n  En espera: Falta de material (Falta esmalte negro), se espera para el jueves 03/12." in body
    assert body.endswith("\nPintura, jueves 03/12: faltan 11 h.")


def test_rf16_el_resumen_da_las_mismas_cifras_que_el_tablero(pla):
    body = text(pla, "semana")
    assert body.startswith("Resumen de la semana del 30/11 al 06/12/2026\n")
    # Las mismas cifras que `frontend/lib/plan.test.ts`.
    assert "\nCumplimiento del plan: 0,91, " in body
    assert "\nTrabajo hecho: 36 %. Tocaba el 39 % de 454,2 h.\nActividades atrasadas: 5.\n" in body
    assert "\nCarp. metálica: 0,77, atrasado.\n" in body
    assert "\nEsperas abiertas: 2. " in body


def test_rf14_el_resumen_cuenta_lo_entregado_esta_semana(pla):
    before = text(pla, "semana")
    line = next(l for l in ok(pla.get("/plan"))["lines"] if l["status"] == "culminado")
    ok(pla.post(f"/lines/{line['code']}/deliveries", json={"quantity": 1}), 201)
    assert "80 unidades de 2 O.P.P." in before and "81 unidades de 2 O.P.P." in text(pla, "semana")


def test_rnf01_preparar_no_cambia_el_programa_ni_acepta_otra_cosa(pla):
    before = ok(pla.get("/plan"))
    for kind in ("riesgos", "semana"):
        after = ok(pla.post("/mails/prepare", json={"kind": kind}))["plan"]
        assert after["blocks"] == before["blocks"] and after["lines"] == before["lines"]
    assert pla.post("/mails/prepare", json={"kind": "otro"}).status_code == 422


def test_una_base_vacia_no_tiene_nada_en_riesgo(pla, sql):
    sql("TRUNCATE customer_orders CASCADE")
    assert "Ninguna O.P.P. pendiente está en riesgo" in text(pla, "riesgos")
    assert "sin datos" in text(pla, "semana")


@pytest.mark.parametrize(("now", "done"), [
    ("2026-12-01T07:59", [[], []]),
    ("2026-12-01T08:00", [["riesgos"], []]),
    ("2026-12-01T16:30", [["hoja", "riesgos"], []]),
    ("2026-12-05T16:29", [["riesgos"], []]),
    ("2026-12-05T16:30", [["hoja", "riesgos", "semana"], []]),
    ("2026-12-06T17:00", [[], []]),
])
def test_rf17_cada_correo_se_prepara_solo_a_su_hora_una_vez_y_solo_si_hoy_se_trabaja(client, connection, now, done):
    at = datetime.fromisoformat(now).replace(tzinfo=clock.PLANT)
    with Session(connection, join_transaction_mode="create_savepoint") as db, db.begin():
        assert [tareas.tick(db, at) for _ in done] == done


def test_rn09_si_el_sabado_es_feriado_el_resumen_sale_el_viernes(client, connection, sql):
    sql("INSERT INTO holidays (day, name) VALUES ('2026-12-05', 'Inventado')")
    with Session(connection, join_transaction_mode="create_savepoint") as db, db.begin():
        assert "semana" in tareas.tick(db, datetime(2026, 12, 4, 16, 30, tzinfo=clock.PLANT))
    assert str(sql("SELECT day FROM outbound_mails WHERE kind = 'semana'").scalar()) == "2026-11-30"


def test_rn09_la_hoja_del_sabado_es_para_el_lunes(client, connection, sql):
    with Session(connection, join_transaction_mode="create_savepoint") as db, db.begin():
        tareas.tick(db, datetime(2026, 12, 5, 17, tzinfo=clock.PLANT))
    assert str(sql("SELECT day FROM outbound_mails WHERE kind = 'hoja'").scalar()) == "2026-12-07"
