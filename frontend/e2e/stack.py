"""Base recién creada con el ejemplo y la API encima, para un proceso de pruebas: `python e2e/stack.py <número> <puerto>`.

Se ejecuta desde `backend/`. Solo toca bases cuyo nombre empieza por «pruebas_e2e_».
"""

import os
import sys

import psycopg
import uvicorn
from alembic import command
from alembic.config import Config

number, port = int(sys.argv[1]), int(sys.argv[2])
base = os.environ.get("TEST_DATABASE_URL")
if not base:
    sys.exit("Falta TEST_DATABASE_URL: la base de PostgreSQL de las pruebas (mira backend/README.md)")
server, name = base.rsplit("/", 1)[0], f"pruebas_e2e_{number}"
with psycopg.connect(base, autocommit=True) as connection:
    connection.execute(f"DROP DATABASE IF EXISTS {name} WITH (FORCE)")
    connection.execute(f"CREATE DATABASE {name}")
os.environ |= {"DATABASE_URL": f"{server}/{name}", "APP_NOW": "2026-12-01T15:40"}
sys.path.insert(0, os.getcwd())
command.upgrade(Config("alembic.ini"), "head")

from app.cli import main  # noqa: E402

if main(["ejemplo"]):
    sys.exit("No se pudo crear el ejemplo")
uvicorn.run("app.main:app", port=port, log_level="warning")
