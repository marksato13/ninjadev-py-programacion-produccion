"""Órdenes de administración: `python -m app.cli usuario`, `baja`, `sin-codigo` y `ejemplo`."""

import argparse
import getpass
import sys

from sqlalchemy.orm import Session

from app import clock, demo, models  # noqa: F401
from app.db import engine
from app.errors import RuleError
from app.modules.cuentas import service as cuentas
from app.modules.nucleo import service as nucleo


def main(argv: list[str] | None = None) -> int:
    parser = argparse.ArgumentParser(prog="python -m app.cli")
    orders = parser.add_subparsers(dest="order", required=True)
    user = orders.add_parser("usuario", help="crea una cuenta o cambia su nombre, cargo y contraseña")
    user.add_argument("usuario")
    user.add_argument("nombre")
    user.add_argument("cargo", help="código del cargo: supervision, planificacion, ventas…")
    off = orders.add_parser("baja", help="desactiva una cuenta y cierra sus sesiones")
    off.add_argument("usuario")
    plain = orders.add_parser("sin-codigo", help="quita la verificación en dos pasos a quien perdió el teléfono y sus códigos")
    plain.add_argument("usuario")
    orders.add_parser("ejemplo", help="llena una base vacía con datos inventados y una cuenta por cargo con contraseña «demo»")
    args = parser.parse_args(argv)

    # La contraseña se pide antes de abrir la base: mientras alguien la escribe, nadie espera.
    password = ""
    if args.order == "usuario":
        password = getpass.getpass(f"Contraseña ({cuentas.MIN_PASSWORD} caracteres o más): ") if sys.stdin.isatty() else sys.stdin.readline().rstrip("\n")
        if len(password) < cuentas.MIN_PASSWORD:
            print("La contraseña es corta. No se guardó nada.", file=sys.stderr)
            return 1

    with Session(engine()) as db, db.begin():
        nucleo.lock(db)
        if args.order == "usuario":
            known = [r.code for r in cuentas.roles(db)]
            if args.cargo not in known:
                print(f"No existe el cargo «{args.cargo}». Usa uno de estos: {', '.join(known)}.", file=sys.stderr)
                return 1
            cuentas.save_user(db, args.usuario, args.nombre, args.cargo, password)
            print(f"Cuenta «{args.usuario}» guardada.")
        elif args.order == "baja":
            if not cuentas.deactivate(db, args.usuario):
                print("Esa cuenta no existe.", file=sys.stderr)
                return 1
            print(f"Cuenta «{args.usuario}» desactivada.")
        elif args.order == "sin-codigo":
            try:
                name = cuentas.drop_second_factor_of(db, None, cuentas.user_id(db, args.usuario))
            except RuleError as error:
                print(error.detail, file=sys.stderr)
                return 1
            nucleo.record(db, None, "cuenta", f"Cuenta «{name}»: verificación en dos pasos quitada desde el servidor.", area="cuentas")
            print(f"Cuenta «{name}»: ya entra solo con su contraseña.")
        else:
            if cuentas.count_users(db) and not demo.enabled(db):
                print("La base ya tiene cuentas propias. No se tocó nada.", file=sys.stderr)
                return 1
            try:
                demo.seed(db, clock.now())
            except RuleError as error:
                print(error.detail, file=sys.stderr)
                return 1
            for role in cuentas.roles(db):
                cuentas.save_user(db, role.code, role.name, role.code, "demo")
            print("Datos de ejemplo guardados. Una cuenta por cargo, con su mismo nombre y contraseña demo.")
    return 0


if __name__ == "__main__":
    raise SystemExit(main())
