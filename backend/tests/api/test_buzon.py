"""El buzón de Outlook, con un Microsoft simulado: nada de esto usa la red."""

import io
import json
import logging
from contextlib import contextmanager
from datetime import datetime, timedelta
from email.message import EmailMessage
from http.server import BaseHTTPRequestHandler, HTTPServer
from threading import Thread
from urllib.error import HTTPError
from urllib.parse import parse_qs, unquote, urlsplit
from urllib.request import Request

import pytest
from sqlalchemy.orm import Session

from app import clock, tareas
from app.modules.correo import ejemplo, outlook

from .conftest import ok

ACCESS = outlook.Config("inquilino", "aplicacion", "clave-inventada", "pedidos@planta.example")
SENDER = "ventas@cliente.example"
PASS = "spf=pass smtp.mailfrom=cliente.example; dkim=pass header.d=cliente.example;dmarc=pass action=none header.from=cliente.example;compauth=pass reason=100"


def mail(key: str, sender: str = SENDER, verdicts: tuple[str, ...] = (PASS,), body: str = "Pedido: PV-0700") -> bytes:
    message = EmailMessage()
    for verdict in verdicts:
        message["Authentication-Results"] = verdict
    message["Message-ID"] = f"<{key}@x.example>"
    message["From"] = f"Alguien <{sender}>"
    message["Subject"] = f"Correo {key}"
    message.set_content(body)
    return message.as_bytes()


class Microsoft:
    """Responde como Graph y anota lo que se le pide."""

    def __init__(self, *mails: bytes, page: int = 50) -> None:
        self.mails, self.page, self.asked, self.fail = list(mails), page, [], {}

    def __call__(self, request: Request, limit: int) -> bytes:
        url = urlsplit(request.full_url)
        self.asked.append((request.get_method(), url.path))
        for part, code in self.fail.items():
            if part in url.path:
                if code is None:
                    raise TimeoutError
                raise HTTPError(request.full_url, code, "", {}, io.BytesIO(b"detalle interno"))  # type: ignore[arg-type]
        if url.hostname == "login.microsoftonline.com":
            form = parse_qs(request.data.decode())  # type: ignore[union-attr]
            assert form["client_secret"] == [ACCESS.secret] and form["scope"] == ["https://graph.microsoft.com/.default"]
            return b'{"access_token": "permiso"}'
        assert url.hostname == "graph.microsoft.com" and request.get_header("Authorization") == "Bearer permiso"
        assert unquote(url.path).startswith(f"/v1.0/users/{ACCESS.mailbox}/")
        if url.path.endswith("/$value"):
            return self.mails[int(url.path.split("/")[-2])][:limit]
        query = parse_qs(url.query)
        assert query["$filter"][0].startswith("receivedDateTime ge ")
        start = int(query.get("$skip", ["0"])[0])
        answer = {"value": [self.item(i) for i in range(start, min(start + self.page, len(self.mails)))]}
        if start + self.page < len(self.mails):
            answer["@odata.nextLink"] = f"{request.full_url.split('&$skip')[0]}&$skip={start + self.page}"
        return json.dumps(answer).encode()

    def item(self, at: int) -> dict:
        lines = dict(line.split(": ", 1) for line in self.mails[at].decode().split("\n\n")[0].split("\n") if ": " in line)
        return {
            "id": str(at), "internetMessageId": lines["Message-ID"], "subject": lines["Subject"],
            "from": {"emailAddress": {"address": lines["From"].split("<")[1].rstrip(">")}},
        }

    def downloads(self) -> int:
        return sum(path.endswith("/$value") for _, path in self.asked)


@pytest.fixture
def begin(client, connection, sql):
    sql("DELETE FROM settings WHERE key = 'demo'")

    @contextmanager
    def session():
        with Session(connection, join_transaction_mode="create_savepoint") as db, db.begin():
            yield db

    return session


@pytest.fixture
def ready(sup, begin):
    ok(sup.post("/mailbox/senders", json={"address": SENDER}), 201)
    ok(sup.put("/mailbox/days", json={"days": 30}))
    return lambda microsoft, now=None, access=ACCESS: tareas.read_mailbox(begin, now or clock.now(), access, microsoft)


def inbound(user) -> list[dict]:
    return ok(user.get("/mails"))["inbound"]


def test_sin_datos_de_acceso_esta_apagado(monkeypatch, sup, ready):
    for name in ("TENANT", "CLIENT_ID", "CLIENT_SECRET", "MAILBOX"):
        monkeypatch.delenv(f"OUTLOOK_{name}", raising=False)
    assert outlook.config() is None
    monkeypatch.setenv("OUTLOOK_TENANT", "x")
    assert outlook.config() is None
    microsoft = Microsoft(mail("a"))
    assert ready(microsoft, access=None) == 0 and microsoft.asked == []
    assert ok(sup.get("/mailbox"))["state"] == "apagado"


def test_en_una_base_de_ejemplo_no_entra_ningun_correo_real(sup, ready, sql):
    sql("INSERT INTO settings (key, value, description) VALUES ('demo', 'true', '')")
    microsoft = Microsoft(mail("a"))
    assert ready(microsoft) == 0 and microsoft.asked == []


def test_sin_remitentes_o_sin_plazo_no_se_consulta_el_buzon(sup, begin):
    microsoft = Microsoft(mail("a"))
    run = lambda: tareas.read_mailbox(begin, clock.now(), ACCESS, microsoft)  # noqa: E731
    assert ok(sup.get("/mailbox"))["days"] == 0
    run()
    ok(sup.post("/mailbox/senders", json={"address": SENDER}), 201)
    run()
    assert microsoft.asked == [] and ok(sup.get("/mailbox"))["state"] == "incompleto"


def test_solo_entra_lo_de_los_remitentes_de_la_lista_y_una_vez(pla, ready):
    excel = ejemplo.mails(clock.now().date())[0].replace(b"excel@ejemplo.invalid", SENDER.encode())
    microsoft = Microsoft(mail("a"), mail("b", "otra@cliente.example"), b"Authentication-Results: " + PASS.encode() + b"\n" + excel, page=1)
    assert ready(microsoft) == 2 and microsoft.downloads() == 2
    assert ready(microsoft) == 0 and microsoft.downloads() == 2
    assert {(m["subject"], m["read_with"], m["status"]) for m in inbound(pla)} == {
        ("Correo a", "nada", "pendiente"), ("Pedido PV-0501 con desglose", "tabla", "pendiente")}
    box = ok(pla.get("/mailbox"))
    assert box["state"] == "conectado" and box["read"] and not box["problem"]


def test_solo_se_pide_y_se_descarga_nunca_se_escribe_en_el_buzon(ready):
    microsoft = Microsoft(mail("a"))
    ready(microsoft)
    assert [method for method, path in microsoft.asked if "/users/" in path] == ["GET", "GET"]


@pytest.mark.parametrize("verdicts", [
    (), (PASS.replace("compauth=pass", "compauth=fail"),), (PASS.replace("compauth=pass", "compauth=softpass"),),
    (PASS.replace("header.from=cliente.example", "header.from=otro.example"),),
    (PASS.replace("compauth=pass", "compauth=fail"), PASS), (PASS, PASS), ("dmarc=pass header.from=cliente.example",),
])
def test_un_remitente_sin_confirmar_se_avisa_y_no_se_lee(pla, ready, verdicts):
    assert ready(Microsoft(mail("a", verdicts=verdicts))) == 1
    (got,) = inbound(pla)
    assert got["sender"] == SENDER and got["body"] == "" and got["draft"] is None and "no confirma" in got["problems"][0]


def test_manda_el_remitente_del_mensaje_y_no_el_que_dice_la_lista(pla, ready):
    microsoft = Microsoft(mail("a", "otra@cliente.example"))
    microsoft.item = lambda at: {"id": "0", "internetMessageId": "<a>", "subject": "x", "from": {"emailAddress": {"address": SENDER.upper()}}}
    ready(microsoft)
    assert inbound(pla)[0]["body"] == ""


def test_un_correo_enorme_o_roto_no_para_a_los_demas(pla, ready, monkeypatch):
    monkeypatch.setattr(outlook, "MAX_MESSAGE", 2000)
    microsoft = Microsoft(mail("a", body="x" * 3000), mail("b"))
    assert ready(microsoft) == 2
    assert any("pesa demasiado" in str(m["problems"]) for m in inbound(pla))


def test_el_remitente_quitado_mientras_se_leia_ya_no_entra(ready, sup):
    microsoft = Microsoft(mail("a"))
    sender = ok(sup.get("/mailbox"))["senders"][0]["id"]

    def get(request: Request, limit: int) -> bytes:
        if request.full_url.endswith("$value"):
            ok(sup.delete(f"/mailbox/senders/{sender}"))
        return microsoft(request, limit)

    assert ready(get) == 0 and inbound(sup) == []


@pytest.mark.parametrize(("part", "code", "says"), [
    ("oauth2", 401, "datos de acceso"), ("mailFolders", 403, "permiso"), ("mailFolders", 404, "no encuentra"),
    ("mailFolders", 503, "503"), ("oauth2", None, "no respondió"),
])
def test_un_fallo_de_microsoft_se_ve_sin_contar_nada_interno_y_se_recupera(pla, ready, caplog, part, code, says):
    microsoft = Microsoft(mail("a"))
    ready(microsoft)
    microsoft.fail = {part: code}
    with caplog.at_level(logging.DEBUG):
        assert ready(microsoft) == 0
    box = ok(pla.get("/mailbox"))
    assert box["state"] == "falla" and says in box["problem"] and box["read"]
    for secret in (ACCESS.secret, "detalle interno", SENDER):
        assert secret not in box["problem"] + caplog.text + repr(ACCESS)
    microsoft.fail = {}
    ready(microsoft)
    assert ok(pla.get("/mailbox"))["state"] == "conectado"


def test_un_correo_que_falla_no_tapa_a_los_siguientes(pla, ready):
    microsoft = Microsoft(mail("a"), mail("b"))
    microsoft.fail = {"/messages/0/": 500}
    assert ready(microsoft) == 1 and ok(pla.get("/mailbox"))["state"] == "falla"
    microsoft.fail = {"/messages/0/": 404}
    assert ready(microsoft) == 0 and ok(pla.get("/mailbox"))["state"] == "conectado"


def test_la_paginacion_no_lleva_el_permiso_a_otro_sitio(pla, ready):
    asked = []

    def get(request: Request, limit: int) -> bytes:
        asked.append(request.host)
        if "oauth2" in request.full_url:
            return b'{"access_token": "permiso"}'
        return b'{"value": [], "@odata.nextLink": "https://graph.microsoft.com.malo.example/"}'

    ready(get)
    assert asked == ["login.microsoftonline.com", "graph.microsoft.com"] and ok(pla.get("/mailbox"))["state"] == "falla"


def test_una_redireccion_no_se_sigue():
    asked = []

    class Handler(BaseHTTPRequestHandler):
        def do_GET(self) -> None:  # noqa: N802
            asked.append(self.path)
            self.send_response(302)
            self.send_header("Location", "/otro")
            self.end_headers()

        def log_message(self, *args: object) -> None:
            pass

    with HTTPServer(("127.0.0.1", 0), Handler) as server:
        Thread(target=server.serve_forever, daemon=True).start()
        with pytest.raises(HTTPError):
            outlook.fetch(Request(f"http://127.0.0.1:{server.server_port}/"), 10)
        server.shutdown()
    assert asked == ["/"]


def test_los_correos_se_borran_a_su_plazo_y_no_vuelven_a_entrar(pla, ready, begin, sql):
    microsoft = Microsoft(mail("a"))
    ready(microsoft)
    number = len(ok(pla.get("/plan"))["orders"])

    def tick(days: int) -> int:
        with begin() as db:
            tareas.tick(db, clock.now() + timedelta(days=days))
        return sql("SELECT count(*) FROM inbound_mails").scalar_one()

    assert tick(29) == 1 and tick(31) == 0
    assert ok(pla.get("/changes?kind=correo&limit=100"))["changes"][0]["summary"].startswith(("Se borró", "Preparado"))
    assert sql("SELECT count(*) FROM changes WHERE summary = 'Se borró 1 correo por su plazo.'").scalar_one() == 1
    assert len(ok(pla.get("/plan"))["orders"]) == number


def test_el_plazo_nunca_es_menor_que_lo_que_se_mira_hacia_atras(sup):
    assert sup.put("/mailbox/days", json={"days": 6}).status_code == 422
    ok(sup.put("/mailbox/days", json={"days": 7}))
    assert ok(sup.get("/mailbox"))["days"] == 7


def test_rnf03_la_lista_de_remitentes_se_anota_y_se_deshace(sup):
    change = ok(sup.post("/mailbox/senders", json={"address": " Ventas@Cliente.example "}), 201)["change"]
    assert [s["address"] for s in ok(sup.get("/mailbox"))["senders"]] == [SENDER]
    assert sup.post("/mailbox/senders", json={"address": SENDER}).status_code == 409
    ok(sup.post(f"/changes/{change}/undo"))
    assert ok(sup.get("/mailbox"))["senders"] == []
    assert sup.delete("/mailbox/senders/999").status_code == 404


@pytest.mark.parametrize("address", ["cliente.example", "@", "a@b", "a b@cliente.example", "a@x.example,b@y.example", "@gmail.com", "*@cliente.example"])
def test_una_direccion_mal_escrita_o_un_dominio_abierto_no_entra(sup, address):
    assert sup.post("/mailbox/senders", json={"address": address}).status_code == 422


def test_un_dominio_entero_no_incluye_a_los_parecidos():
    for address, valid in ((SENDER, True), ("x@otro.cliente.example", False), ("x@malcliente.example", False), ("", False)):
        assert outlook.allowed(address, {"@cliente.example"}) is valid


def test_planificacion_ve_la_lista_pero_no_la_cambia(pla):
    ok(pla.get("/mailbox"))
    assert pla.post("/mailbox/senders", json={"address": SENDER}).status_code == 403
    assert pla.put("/mailbox/days", json={"days": 30}).status_code == 403
    assert pla.delete("/mailbox/senders/1").status_code == 403
