"""La cuenta con la que trabaja la API: lee y escribe filas, nada más. `python -m app.permisos`, después de migrar.

Se conecta con la cuenta de administración (`DATABASE_URL`), deja lista la otra y escribe su dirección en
`DATABASE_URL_FILE`. La API solo recibe ese archivo: nunca ve la contraseña de administración.
"""

import os
import secrets
from pathlib import Path

from psycopg import sql
from sqlalchemy import Connection, make_url

from app.db import database_url, engine

ONLY_GROW = ("changes", "change_rows")
"""El registro de cambios: se añade, no se corrige ni se borra."""
READ_ONLY = ("alembic_version",)


def grant(connection: Connection, password: str) -> str:
    """Crea o pone al día la cuenta de esta base y devuelve su nombre. Quita antes lo que tuviera de más."""
    raw = connection.connection.driver_connection
    database = raw.info.dbname
    role = f"{database}_app"
    # Se manda ya cifrada: así no queda escrita en los registros de PostgreSQL.
    hidden = raw.pgconn.encrypt_password(password.encode(), role.encode(), b"scram-sha-256").decode()
    names = {"role": sql.Identifier(role), "database": sql.Identifier(database), "password": sql.Literal(hidden)}

    def run(order: str, **more: sql.Composable) -> None:
        raw.execute(sql.SQL(order).format(**names, **more))

    if not raw.execute("SELECT 1 FROM pg_roles WHERE rolname = %s", (role,)).fetchone():
        run("CREATE ROLE {role}")
    run("ALTER ROLE {role} LOGIN NOSUPERUSER NOCREATEDB NOCREATEROLE NOREPLICATION NOBYPASSRLS PASSWORD {password}")
    run("REVOKE ALL ON DATABASE {database} FROM PUBLIC, {role}")
    run("GRANT CONNECT ON DATABASE {database} TO {role}")
    run("REVOKE ALL ON SCHEMA public FROM {role}")
    run("GRANT USAGE ON SCHEMA public TO {role}")
    run("REVOKE ALL ON ALL TABLES IN SCHEMA public FROM {role}")
    run("REVOKE ALL ON ALL SEQUENCES IN SCHEMA public FROM {role}")
    run("GRANT SELECT, INSERT, UPDATE, DELETE ON ALL TABLES IN SCHEMA public TO {role}")
    run("GRANT USAGE, SELECT ON ALL SEQUENCES IN SCHEMA public TO {role}")
    run("REVOKE UPDATE, DELETE ON {tables} FROM {role}", tables=sql.SQL(", ").join(map(sql.Identifier, ONLY_GROW)))
    run("REVOKE INSERT, UPDATE, DELETE ON {tables} FROM {role}", tables=sql.SQL(", ").join(map(sql.Identifier, READ_ONLY)))
    return role


def kept_password(file: Path) -> str:
    """La que ya se usaba, para no dejar fuera a la API en marcha; si no hay, una al azar."""
    try:
        return make_url(file.read_text(encoding="utf-8").strip()).password or secrets.token_urlsafe(32)
    except FileNotFoundError:
        return secrets.token_urlsafe(32)


def main() -> None:
    file = Path(os.environ["DATABASE_URL_FILE"])
    password = kept_password(file)
    with engine().begin() as connection:
        role = grant(connection, password)
        url = make_url(database_url()).set(drivername="postgresql", username=role, password=password)
        # Con otro nombre y luego en su sitio: la API nunca lee un archivo a medias. Solo lo lee su dueño.
        draft = file.with_suffix(".nuevo")
        draft.unlink(missing_ok=True)
        with os.fdopen(os.open(draft, os.O_WRONLY | os.O_CREAT | os.O_EXCL, 0o600), "w", encoding="utf-8") as out:
            out.write(url.render_as_string(hide_password=False))
        draft.replace(file)
    print(f"Cuenta «{role}» lista: lee y escribe filas, no cambia la estructura.")


if __name__ == "__main__":
    main()
