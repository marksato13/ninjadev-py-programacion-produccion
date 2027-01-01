"""Verificación en dos pasos y enlaces para recuperar la contraseña."""

import time

import pytest

from app import cli
from app.modules.cuentas import totp

from .conftest import enter, ok

NEW = "clave-recuperada-1"


def enter_with(client, user="planificacion", password="demo", code="", address="10.0.0.1"):
    return client.post("/session", json={"user": user, "password": password, "code": code}, headers={"x-forwarded-for": address})


def recover(client, token, new=NEW):
    return client.post("/session/recovery", json={"token": token, "new": new})


def code(secret, ahead=1):
    """El del paso siguiente: el actual ya se gastó al activar."""
    return totp.code_at(secret, int(time.time()) // totp.PERIOD + ahead)


@pytest.fixture
def secured(pla):
    secret = ok(pla.post("/session/second-factor", json={"current": "demo"}))["secret"]
    return secret, ok(pla.put("/session/second-factor", json={"code": code(secret, 0)}))["codes"]


def account(sup, user):
    return next(u for u in ok(sup.get("/users")) if u["user"] == user)


def test_activar_pide_la_contrasena_y_un_codigo_bueno(client, pla, sql):
    other = enter(client, "planificacion")
    assert pla.post("/session/second-factor", json={"current": "mala"}).status_code == 422
    assert pla.put("/session/second-factor", json={"code": "123456"}).status_code == 409, "no había nada a medias"
    started = ok(pla.post("/session/second-factor", json={"current": "demo"}))
    assert started["secret"] in started["uri"]
    assert enter_with(client).status_code == 200, "a medio configurar se sigue entrando igual"
    assert pla.put("/session/second-factor", json={"code": "no"}).status_code == 422
    codes = ok(pla.put("/session/second-factor", json={"code": code(started["secret"], 0)}))["codes"]
    assert len(set(codes)) == 10
    assert ok(pla.get("/session/second-factor")) == {"on": True, "codes_left": 10}
    assert other.get("/session").status_code == 401, "las demás sesiones se cierran"
    assert pla.post("/session/second-factor", json={"current": "demo"}).status_code == 409
    kept = str(sql("SELECT code_hash FROM recovery_codes").all())
    assert not any(c.replace("-", "") in kept for c in codes)


def test_sin_codigo_no_se_entra_y_cada_uno_vale_una_vez(client, secured):
    secret, codes = secured
    asked = enter_with(client)
    assert asked.status_code == 428 and "token" not in asked.json()
    good = code(secret)
    assert enter_with(client, password="mala", code=good).status_code == 401, "el código no sustituye a la contraseña"
    assert enter_with(client, code=f"{good[:3]} {good[3:]}").status_code == 200
    assert enter_with(client, code=good).status_code == 428, "ya se usó"
    assert enter_with(client, code=codes[0].upper()).status_code == 200
    assert enter_with(client, code=codes[0]).status_code == 428


def test_el_freno_de_los_codigos_es_por_cuenta(client, secured):
    for i in range(5):
        assert enter_with(client, code="000", address=f"10.0.1.{i}").status_code == 428
    assert enter_with(client, code=code(secured[0]), address="10.0.2.1").status_code == 429


def test_quitarla_pide_la_contrasena_o_a_quien_administra(client, sup, pla, secured, sql):
    planner = account(sup, "planificacion")
    assert planner["second_factor"] and not account(sup, "supervision")["second_factor"]
    assert pla.delete(f"/users/{planner['id']}/second-factor").status_code == 403
    assert pla.post("/session/second-factor/off", json={"current": "mala"}).status_code == 422
    ok(sup.delete(f"/users/{planner['id']}/second-factor"))
    assert enter_with(client).status_code == 200
    assert sup.delete(f"/users/{planner['id']}/second-factor").status_code == 409
    assert sup.delete(f"/users/{account(sup, 'supervision')['id']}/second-factor").status_code == 409
    assert sql("SELECT count(*) FROM recovery_codes").scalar() == 0


def test_la_propia_se_quita_con_la_contrasena(client, pla, secured):
    ok(pla.post("/session/second-factor/off", json={"current": "demo"}))
    assert ok(pla.get("/session/second-factor")) == {"on": False, "codes_left": 0}
    assert enter_with(client).status_code == 200


def test_el_enlace_pone_la_contrasena_una_sola_vez(client, sup, pla, sql):
    path = f"/users/{account(sup, 'planificacion')['id']}/password-link"
    assert pla.post(path).status_code == 403
    first, token = (ok(sup.post(path), 201)["token"] for _ in range(2))
    assert recover(client, first).status_code == 410, "pedir otro anula el anterior"
    assert recover(client, token, "corta").status_code == 422
    ok(pla.get("/session"))
    assert recover(client, token).status_code == 204
    assert pla.get("/session").status_code == 401
    assert enter_with(client).status_code == 401 and enter_with(client, password=NEW).status_code == 200
    assert recover(client, token).status_code == 410
    log = str(ok(sup.get("/changes")))
    assert "con un enlace" in log and token not in log
    assert sql("SELECT count(*) FROM password_links").scalar() == 0


def test_un_enlace_caducado_o_de_una_cuenta_de_baja_no_vale(client, sup, sql):
    planner = account(sup, "planificacion")
    path = f"/users/{planner['id']}/password-link"
    token = ok(sup.post(path), 201)["token"]
    sql("UPDATE password_links SET expires_at = now() - interval '1 minute'")
    assert recover(client, token).status_code == 410
    token = ok(sup.post(path), 201)["token"]
    ok(sup.put(f"/users/{planner['id']}", json={"name": planner["name"], "role": planner["role"], "active": False}))
    assert recover(client, token).status_code == 410
    assert sup.post(path).status_code == 409
    assert sup.post(f"/users/{account(sup, 'supervision')['id']}/password-link").status_code == 409


def test_el_enlace_no_salta_el_segundo_factor(client, sup, secured):
    token = ok(sup.post(f"/users/{account(sup, 'planificacion')['id']}/password-link"), 201)["token"]
    assert recover(client, token).status_code == 204
    assert enter_with(client, password=NEW).status_code == 428
    assert enter_with(client, password=NEW, code=secured[1][0]).status_code == 200


def test_desde_el_servidor_solo_se_quita_a_quien_la_tiene(monkeypatch, engine, capsys):
    monkeypatch.setattr(cli, "engine", lambda: engine)
    assert cli.main(["sin-codigo", "nadie"]) == 1 and cli.main(["sin-codigo", "ventas"]) == 1
    assert "no tiene la verificación" in capsys.readouterr().err


# ---------- Cargos que la piden ----------

def ask(client, role, asked=True):
    granted = next(r for r in ok(client.get("/roles"))["roles"] if r["code"] == role)["permissions"]
    return client.put(f"/roles/{role}/permissions", json={"permissions": granted, "second_factor": asked})


def test_el_cargo_que_la_pide_no_hace_nada_hasta_activarla(client, sup, pla):
    assert ok(pla.get("/plan")) and not ok(pla.get("/session"))["setup_pending"]
    ok(ask(sup, "planificacion"))
    assert "pide la verificación en dos pasos" in ok(sup.get("/changes"))["changes"][0]["summary"]
    for late in (pla, enter(client, "planificacion")):
        assert ok(late.get("/session"))["setup_pending"]
        for path in ("/plan", "/plan/version", "/changes", "/catalog"):
            assert late.get(path).status_code == 403, path
        assert late.post("/orders", json={}).status_code == 403
    secret = ok(pla.post("/session/second-factor", json={"current": "demo"}))["secret"]
    ok(pla.put("/session/second-factor", json={"code": code(secret, 0)}))
    assert not ok(pla.get("/session"))["setup_pending"] and ok(pla.get("/plan"))
    assert pla.post("/session/second-factor/off", json={"current": "demo"}).status_code == 409, "no se la puede quitar"
    ok(sup.delete(f"/users/{account(sup, 'planificacion')['id']}/second-factor"))
    assert pla.get("/plan").status_code == 403, "con teléfono nuevo, la configura otra vez"
    ok(ask(sup, "planificacion", False))
    assert ok(pla.get("/plan"))


def test_quien_administra_activa_la_suya_antes_de_pedirla_a_su_cargo(sup):
    role = ok(sup.get("/session"))["role"]
    assert ask(sup, role).status_code == 409
    secret = ok(sup.post("/session/second-factor", json={"current": "demo"}))["secret"]
    ok(sup.put("/session/second-factor", json={"code": code(secret, 0)}))
    ok(ask(sup, role))
    assert ok(sup.get("/plan"))


def test_cambiar_permisos_sin_decir_nada_no_toca_los_dos_pasos(sup):
    ok(ask(sup, "ventas"))
    granted = next(r for r in ok(sup.get("/roles"))["roles"] if r["code"] == "ventas")["permissions"]
    ok(sup.put("/roles/ventas/permissions", json={"permissions": granted}))
    assert next(r for r in ok(sup.get("/roles"))["roles"] if r["code"] == "ventas")["second_factor"]
