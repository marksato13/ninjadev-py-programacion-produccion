"""Escribe `openapi.json`: `python -m app.contrato`."""

import json
from pathlib import Path

from app.main import app

if __name__ == "__main__":
    target = Path(__file__).parents[1] / "openapi.json"
    target.write_text(json.dumps(app.openapi(), ensure_ascii=False, indent=1) + "\n", encoding="utf-8", newline="\n")
    print(target)
