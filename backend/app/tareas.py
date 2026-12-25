"""Lo que se hace solo, sin que nadie pulse nada: `python -m app.tareas`. Un proceso aparte de la API."""

import logging
import time
from datetime import datetime

from sqlalchemy.exc import SQLAlchemyError
from sqlalchemy.orm import Session

from app import clock, models  # noqa: F401
from app.db import engine
from app.modules.correo import service as correo
from app.modules.nucleo import service as nucleo
from app.modules.tablero import informes

EVERY = 60
logger = logging.getLogger("tareas")


def tick(db: Session, now: datetime) -> list[str]:
    """Prepara la hoja, el aviso y el resumen que toquen. Devuelve qué preparó."""
    nucleo.lock(db)
    done = []
    for kind in correo.TIMES:
        if day := correo.due(db, now, kind):
            correo.save(db, None, now, kind, day, *informes.write(db, now, kind, day))
            done.append(kind)
    return done


def main() -> None:
    logging.basicConfig(level=logging.INFO, format="%(asctime)s %(message)s")
    while True:
        try:
            with Session(engine()) as db, db.begin():
                for kind in tick(db, clock.now()):
                    logger.info("Preparado: %s.", kind)
        except SQLAlchemyError:
            logger.exception("La base no respondió. Se vuelve a intentar.")
        time.sleep(EVERY)


if __name__ == "__main__":
    main()
