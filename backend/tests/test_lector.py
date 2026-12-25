"""Leer correos: qué se entiende, qué se deja vacío y qué no debe tumbar la bandeja."""

import io
import zipfile
from datetime import date
from email.message import EmailMessage

import pytest
from openpyxl import Workbook

from app.modules.correo import ejemplo, lector

HEADER = "O.P.P.\tProducto\tCantidad\tÁrea\tActividad\tMinutos\tTipo"


def mail(body="", files=(), subject="Pedido", html=None):
    m = EmailMessage()
    m["From"], m["Subject"], m["Message-ID"] = "Prueba <a@ejemplo.invalid>", subject, "<1@ejemplo.invalid>"
    m.set_content(body)
    if html is not None:
        m.clear_content()
        m.set_content(html, subtype="html")
    for name, content in files:
        m.add_attachment(content, maintype="application", subtype="octet-stream", filename=name)
    return lector.read(m.as_bytes())


def excel(*rows):
    book, file = Workbook(), io.BytesIO()
    for row in rows:
        book.active.append(row)
    book.save(file)
    return file.getvalue()


def test_rf03_el_excel_adjunto_llena_el_borrador_sin_ia():
    def nobody(_):
        raise AssertionError("Con tabla no se llama a la IA (RNF-01)")

    draft, how = lector.propose(lector.read(ejemplo.mails(date(2026, 12, 1))[0]), nobody)
    assert how == "tabla"
    assert (draft.number, draft.customer, draft.quote, draft.commercial) == ("PV-0501", "Municipalidad inventada", "COT-1301", date(2026, 12, 15))
    assert [(l.code, l.quantity) for l in draft.lines] == [("OPP-0501", "20"), ("OPP-0502", "8")]
    rows = draft.breakdown.split("\n")
    assert rows[0] == HEADER and rows[4] == "OPP-0502\tPoste metálico 3 m\t8\tPintura\tBase y franjas\t30\tunidad"


def test_rf03_las_columnas_pueden_venir_en_otro_orden_y_con_otras_en_medio():
    file = excel([None, "Tipo", "Minutos", "Notas", "Actividad", "ÁREA", "cantidad", "producto", "OPP"], [None, "lote", 24.0, "x", "Impresión", "Impresión", 5, "Señal\tdoble\nlínea", "OPP-9"])
    draft, _ = lector.propose(mail(files=[("a.XLSX", file)]))
    assert draft.breakdown.split("\n")[1] == "OPP-9\tSeñal doble línea\t5\tImpresión\tImpresión\t24\tlote"


def test_rf03_la_tabla_pegada_en_el_texto_tambien_vale():
    draft, how = lector.propose(mail(f"Pedido: PV-7\nFecha comercial: 2026-12-20\n\n{HEADER}\nOPP-1\tPoste\t3\tPintura\tBase\t10\tunidad\n\nSaludos: Ana"))
    assert how == "tabla" and draft.number == "PV-7" and draft.commercial == date(2026, 12, 20) and len(draft.lines) == 1


def test_el_texto_libre_solo_se_entiende_con_quien_lo_interprete():
    free = lector.read(ejemplo.mails(date(2026, 12, 1))[1])
    assert lector.propose(free) == (None, "nada")
    draft, how = lector.propose(free, lector.simulated)
    assert how == "ia" and draft.number == "PV-0502" and draft.breakdown == ""
    assert [(l.code, l.product, l.quantity) for l in draft.lines] == [("", "señales en fibra 75 × 75 cm", "15"), ("", "postes metálicos 3 m", "15")]


def test_un_correo_que_no_es_un_pedido_no_da_borrador():
    assert lector.propose(lector.read(ejemplo.mails(date(2026, 12, 1))[2]), lector.simulated) == (None, "nada")


def test_una_fecha_que_no_se_entiende_queda_vacia():
    assert lector.propose(mail(f"Fecha comercial: el viernes\n{HEADER}\nOPP-1\tP\t1\tPintura\tB\t1\tlote"))[0].commercial is None


@pytest.mark.parametrize(("name", "content", "says"), [
    ("roto.xlsx", b"no es un excel", "No se pudo abrir «roto.xlsx»."),
    ("plano.pdf", b"%PDF", "No se leyó «plano.pdf»: solo se leen archivos .xlsx."),
])
def test_un_adjunto_que_no_se_lee_se_avisa(name, content, says):
    assert mail("Hola", [(name, content)]).problems == [says]


def test_un_excel_que_se_infla_al_abrirlo_se_rechaza():
    file = io.BytesIO()
    with zipfile.ZipFile(file, "w", zipfile.ZIP_DEFLATED) as pack:
        pack.writestr("xl/worksheets/sheet1.xml", b"0" * (lector.MAX_UNZIPPED + 1))
    assert mail("Hola", [("bomba.xlsx", file.getvalue())]).problems == ["No se pudo abrir «bomba.xlsx»."]


def test_el_html_queda_en_texto_sin_programas():
    body = mail(html="<p>Hola</p><script>alert(1)</script><p>15 postes</p>").body
    assert "alert" not in body and "<" not in body and "15 postes" in body


@pytest.mark.parametrize("raw", [b"", b"\0\0", b"Content-Type: text/plain; charset=nada\n\nhola", b"Subject: =?x?b?!!?=\n\n\xff\xfe"])
def test_un_mensaje_danado_no_falla(raw):
    assert lector.propose(lector.read(raw), lector.simulated)[1] == "nada"
