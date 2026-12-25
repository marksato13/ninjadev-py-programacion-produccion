"""ADR 0002: un módulo no lee las tablas de otro, le pide el dato a su servicio."""

import ast
from pathlib import Path

MODULES = Path(__file__).parents[1] / "app" / "modules"


def imports(path: Path) -> set[str]:
    found = set()
    for node in ast.walk(ast.parse(path.read_text(encoding="utf-8"))):
        if isinstance(node, ast.Import):
            found |= {alias.name for alias in node.names}
        elif isinstance(node, ast.ImportFrom) and node.module and not node.level:
            found |= {f"{node.module}.{alias.name}" for alias in node.names}
    return found


def test_ningun_modulo_importa_los_modelos_de_otro():
    for path in MODULES.glob("*/*.py"):
        for name in imports(path):
            parts = name.split(".")
            if parts[:2] == ["app", "modules"] and len(parts) > 3 and parts[2] != path.parent.name:
                assert parts[3] != "models", f"{path.parent.name}/{path.name} importa {name}"


def test_el_motor_no_conoce_la_base_ni_el_reloj():
    for path in (MODULES.parent / "motor").glob("*.py"):
        for name in imports(path):
            assert name.split(".")[0] not in ("app", "sqlalchemy", "fastapi", "os", "random", "time"), f"{path.name} importa {name}"
