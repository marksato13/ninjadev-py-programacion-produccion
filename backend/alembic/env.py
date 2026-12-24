from alembic import context
from app.db import engine
from app.models import metadata

given = context.config.attributes.get("connection")


def run(connection) -> None:
    context.configure(connection=connection, target_metadata=metadata, compare_type=True, compare_server_default=False)
    with context.begin_transaction():
        context.run_migrations()


if given is not None:
    run(given)
else:
    with engine().connect() as connection:
        run(connection)
