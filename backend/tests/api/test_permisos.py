"""Cada cargo ve y cambia solo lo de su área. Lo decide el servidor, no el menú."""

import importlib
import inspect
import pkgutil

import pytest

from app.api import rutas
from app.modules.cuentas.permisos import PERMISSIONS

from .conftest import ok

DELIVERY = ("POST", "/lines/OPP-0198/deliveries", {"quantity": 1})
PEOPLE = ("PUT", "/areas/con/days/2026-12-02/present", {"people": 3})
STAFF = ("POST", "/areas/con/staff", {"people": 5, "valid_from": "2026-12-02"})
USERS = ("GET", "/users", None)
PLAN = ("GET", "/plan", None)


def allowed(client, method, path, body):
    status = client.request(method, path, json=body).status_code
    assert status in (200, 201, 403), status
    return status != 403


@pytest.mark.parametrize(("role", "expected"), [
    ("supervision", {"PLAN", "PEOPLE", "STAFF", "DELIVERY", "USERS"}),
    ("planificacion", {"PLAN", "PEOPLE", "DELIVERY"}),
    ("gerencia", {"PLAN", "USERS"}),
    ("administracion", {"USERS"}),
    ("ventas", {"PLAN"}),
    ("almacen", {"PLAN", "DELIVERY"}),
    ("compras", set()),
    ("calidad", {"PLAN"}),
    ("instalaciones", {"PLAN"}),
    ("mantenimiento", set()),
])
def test_rnf03_cada_cargo_entra_solo_a_lo_suyo(as_role, role, expected):
    person = as_role(role)
    calls = {"PLAN": PLAN, "PEOPLE": PEOPLE, "STAFF": STAFF, "DELIVERY": DELIVERY, "USERS": USERS}
    assert {name for name, call in calls.items() if allowed(person, *call)} == expected


def test_rnf03_un_permiso_nuevo_vale_al_momento_y_queda_anotado(sup, as_role, sql):
    buyer = as_role("compras")
    assert buyer.get("/plan").status_code == 403
    before = next(r for r in ok(sup.get("/roles"))["roles"] if r["code"] == "compras")["permissions"]
    done = ok(sup.put("/roles/compras/permissions", json={"permissions": [*before, "produccion.ver"]}))
    assert done["plan"] is None
    ok(buyer.get("/plan"))
    rows = sql("SELECT op, new->>'permission' FROM change_rows WHERE change_id = :id", id=done["change"]).all()
    assert rows == [("INSERT", "produccion.ver")]
    assert sup.post(f"/changes/{done['change']}/undo").status_code == 409


@pytest.mark.parametrize(("role", "permissions", "status", "text"), [
    ("ventas", ["inventado"], 422, "No existe el permiso"),
    ("ventas", ["ventas.editar"], 422, "hace falta también"),
    ("nadie", [], 404, "No existe el cargo"),
    ("supervision", ["produccion.ver"], 409, "Tu propio cargo"),
])
def test_rnf03_no_se_guardan_permisos_imposibles(sup, role, permissions, status, text):
    before = ok(sup.get("/roles"))
    answer = sup.put(f"/roles/{role}/permissions", json={"permissions": permissions})
    assert answer.status_code == status and text in answer.json()["detail"]
    assert ok(sup.get("/roles")) == before


def test_rnf03_solo_quien_administra_cambia_permisos(as_role):
    for role in ("planificacion", "ventas", "almacen", "compras", "calidad", "instalaciones", "mantenimiento"):
        assert as_role(role).put(f"/roles/{role}/permissions", json={"permissions": list(PERMISSIONS)}).status_code == 403


def test_rnf03_el_registro_ensena_solo_las_areas_de_cada_quien(sup, pla, as_role):
    ok(sup.put("/roles/ventas/permissions", json={"permissions": ["ventas.ver"]}))
    assert "cuentas" in {c["area"] for c in ok(sup.get("/changes"))["changes"]}
    assert {c["area"] for c in ok(pla.get("/changes"))["changes"]} == {"produccion"}
    assert ok(as_role("compras").get("/changes"))["changes"] == []


def test_rnf04_lo_de_otra_area_no_cambia_la_version_del_programa(sup):
    before = ok(sup.get("/plan/version"))
    ok(sup.put("/roles/ventas/permissions", json={"permissions": ["ventas.ver"]}))
    after = ok(sup.get("/plan/version"))
    assert after["version"] == before["version"] and after["pulse"] > before["pulse"]


def test_no_se_crea_una_cuenta_con_un_cargo_inventado(sup):
    data = {"user": "alguien", "name": "Alguien", "role": "jefe", "password": "clave-inventada"}
    assert sup.post("/users", json=data).status_code == 404


def asks(dependant):
    """Qué exige una ruta: los permisos que la abren, o nada."""
    found = set()
    for d in [dependant, *dependant.dependencies]:
        if getattr(d.call, "__qualname__", "").startswith("allow."):
            found |= set(inspect.getclosurevars(d.call).nonlocals["permissions"])
        if d is not dependant:
            found |= asks(d)
    return found


def test_rnf03_toda_ruta_pide_un_permiso_salvo_las_de_esta_lista():
    """Una ruta nueva sin permiso hace fallar esta prueba: o se le pone, o se justifica aquí."""
    areas = [importlib.import_module(f"{rutas.__name__}.{m.name}") for m in pkgutil.iter_modules(rutas.__path__)]
    routes = [(f"{method} {r.path}", asks(r.dependant)) for a in areas for r in a.router.routes for method in r.methods]
    assert len(routes) > 100
    assert {p for _, needs in routes for p in needs} <= PERMISSIONS.keys()
    # La sesión propia y la web pública aparte: el registro ya filtra por áreas y la otra solo devuelve un número.
    free = {name for name, needs in routes if not needs and not name.split()[1].startswith(("/session", "/public/"))}
    assert free == {"GET /changes", "GET /plan/version"}


@pytest.mark.parametrize(("site", "status"), [("cross-site", 403), ("same-site", 403), ("same-origin", 200), (None, 200)])
def test_rnf03_otra_pagina_no_puede_dar_ordenes(sup, site, status):
    headers = {"sec-fetch-site": site} if site else {}
    assert sup.put("/areas/con/days/2026-12-02/present", json={"people": 3}, headers=headers).status_code == status
    assert sup.get("/plan", headers=headers).status_code == 200, "leer no cambia nada, y otra página no ve la respuesta"
