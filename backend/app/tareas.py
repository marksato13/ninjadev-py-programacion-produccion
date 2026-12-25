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
from app.modules.tablero import service as tablero

EVERY = 60
logger = logging.getLogger("tareas")


def tick(db: Session, now: datetime) -> bool:
    """Prepara la hoja del día siguiente cuando toca. Devuelve si hizo algo."""
    nucleo.lock(db)
    day = nucleo.next_work_day(db, now.date())
    if day is None or not correo.sheet_due(db, now, day):
        return False
    subject, body = tablero.sheet(db, now, day)
    correo.save_sheet(db, None, now, day, subject, body)
    return True


def main() -> None:
    logging.basicConfig(level=logging.INFO, format="%(asctime)s %(message)s")
    while True:
        try:
            with Session(engine()) as db, db.begin():
                if tick(db, clock.now()):
                    logger.info("Hoja del día siguiente preparada.")
        except SQLAlchemyError:
            logger.exception("La base no respondió. Se vuelve a intentar.")
        time.sleep(EVERY)


if __name__ == "__main__":
    main()
