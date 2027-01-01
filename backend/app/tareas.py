"""Lo que se hace solo, sin que nadie pulse nada: `python -m app.tareas`. Un proceso aparte de la API."""

import itertools
import logging
import time
from collections.abc import Callable, Iterator
from contextlib import AbstractContextManager, contextmanager
from datetime import datetime

from sqlalchemy.exc import SQLAlchemyError
from sqlalchemy.orm import Session

from app import clock, demo, models  # noqa: F401
from app.db import engine
from app.modules.correo import outlook
from app.modules.correo import service as correo
from app.modules.cuentas import service as cuentas
from app.modules.nucleo import service as nucleo
from app.modules.tablero import informes

EVERY = 60
MAILBOX_EVERY = 5
"""Cada cuántas vueltas se mira el buzón."""
logger = logging.getLogger("tareas")


def tick(db: Session, now: datetime) -> list[str]:
    """Prepara la hoja, el aviso y el resumen que toquen, y borra los correos que pasaron su plazo. Devuelve qué preparó."""
    nucleo.lock(db)
    # Recién instalado no hay quien lo lea, y lo que se escribiera impediría cargar el ejemplo.
    if not cuentas.count_users(db):
        return []
    correo.purge(db, now)
    done = []
    for kind in correo.TIMES:
        if day := correo.due(db, now, kind):
            correo.save(db, None, now, kind, day, *informes.write(db, now, kind, day))
            done.append(kind)
    return done


def read_mailbox(begin: Callable[[], AbstractContextManager[Session]], now: datetime, access: outlook.Config | None, get: outlook.Fetch = outlook.fetch) -> int:
    """Trae los correos nuevos del buzón. Con Microsoft se habla fuera de la base: si tarda, nadie espera."""
    with begin() as db:
        # En una base de ejemplo no entra ningún correo real.
        if access is None or demo.enabled(db):
            correo.forget_check(db)
            return 0
        wanted = correo.search(db, now)
    result = outlook.arrived(access, wanted.since, wanted.senders, wanted.known, get) if wanted else None
    if result and result.problem:
        logger.warning("Buzón: %s", result.problem)
    with begin() as db:
        nucleo.lock(db)
        return correo.checked(db, now, result)


@contextmanager
def _begin() -> Iterator[Session]:
    with Session(engine()) as db, db.begin():
        yield db


def main() -> None:
    logging.basicConfig(level=logging.INFO, format="%(asctime)s %(message)s")
    access = outlook.config()
    logger.info("Buzón de Outlook: %s.", "configurado" if access else "apagado")
    for turn in itertools.count():
        try:
            with _begin() as db:
                for kind in tick(db, clock.now()):
                    logger.info("Preparado: %s.", kind)
            if turn % MAILBOX_EVERY == 0 and (count := read_mailbox(_begin, clock.now(), access)):
                logger.info("Correos nuevos: %s.", count)
        except SQLAlchemyError:
            logger.exception("La base no respondió. Se vuelve a intentar.")
        time.sleep(EVERY)


if __name__ == "__main__":
    main()
