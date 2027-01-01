"""Conexión a PostgreSQL y base común de los modelos."""

import os
from collections.abc import Iterator
from functools import lru_cache
from pathlib import Path

from sqlalchemy import Engine, MetaData, create_engine
from sqlalchemy.orm import DeclarativeBase, Session

from app.errors import RuleError


class Base(DeclarativeBase):
    metadata = MetaData(naming_convention={
        "ix": "ix_%(table_name)s_%(column_0_N_name)s",
        "uq": "uq_%(table_name)s_%(column_0_N_name)s",
        "ck": "ck_%(table_name)s_%(constraint_name)s",
        "fk": "fk_%(table_name)s_%(column_0_name)s",
        "pk": "pk_%(table_name)s",
    })


def database_url() -> str:
    url = os.environ.get("DATABASE_URL", "")
    if not url and (file := os.environ.get("DATABASE_URL_FILE")):
        url = Path(file).read_text(encoding="utf-8").strip()
    if not url:
        raise RuleError(503, "El sistema todavía no tiene base de datos conectada (falta DATABASE_URL).")
    return url.replace("postgresql://", "postgresql+psycopg://", 1)


@lru_cache
def engine() -> Engine:
    return create_engine(database_url(), pool_pre_ping=True, connect_args={"options": "-c timezone=UTC"})


def get_db() -> Iterator[Session]:
    """Una transacción por petición: o se guarda todo o no se guarda nada."""
    with Session(engine()) as session, session.begin():
        yield session
