"""Unidades terminadas según el avance (RN-08, RF-14)."""

import pytest

from app.motor.entregas import Work, finished


@pytest.mark.parametrize(("work", "expected"), [
    ([], 0),
    ([Work("corte", 10, ())], 0),
    ([Work("corte", 10, ((60, 100),))], 10),
    ([Work("corte", 10, ((60, 100),)), Work("pintura", 10, ((30, 0),))], 0),
    ([Work("corte", 10, ((60, 100),)), Work("pintura", 10, ((30, 59),))], 5),
    ([Work("corte", 10, ((60, 100), (20, 0)))], 7),
    ([Work("corte", 6, ((60, 100),)), Work("corte", 4, ((40, 0),))], 6),
    ([Work("corte", 10, ((60, 100),)), Work("rotulado", 4, ((40, 0),))], 6),
    ([Work("pintura", 10, ((60, 0),)), Work("pintura", 10, ((60, 0),))], 0),
], ids=["sin actividades", "sin programar", "todo", "una sin empezar", "media unidad no cuenta", "dos trozos", "dos lotes", "solo algunas la llevan", "dos manos"])
def test_rf14_solo_cuenta_lo_que_paso_por_todo(work, expected):
    assert finished(10, work) == expected
