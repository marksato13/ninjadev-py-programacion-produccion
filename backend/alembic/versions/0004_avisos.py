"""correo: avisos de O.P.P. en riesgo y resumen de la semana

Las horas son provisionales: pregunta 25 de docs/02-preguntas.md.
"""

import sqlalchemy as sa
from alembic import op

revision = "0004"
down_revision = "0003"
branch_labels = None
depends_on = None


def upgrade() -> None:
    op.add_column("outbound_mails", sa.Column("kind", sa.String(), server_default="hoja", nullable=False))
    op.alter_column("outbound_mails", "kind", server_default=None)
    op.create_check_constraint(op.f("ck_outbound_mails_kind"), "outbound_mails", "kind IN ('hoja', 'riesgos', 'semana')")
    op.drop_constraint("uq_outbound_mails_day", "outbound_mails", type_="unique")
    op.create_unique_constraint(op.f("uq_outbound_mails_kind_day"), "outbound_mails", ["kind", "day"])
    op.execute(
        "INSERT INTO settings (key, value, question, description) VALUES "
        "('risk_mail_at', '480', 25, 'Minuto del día desde el que se prepara el aviso de O.P.P. en riesgo (480 son las 08:00).'), "
        "('week_mail_at', '990', 25, 'Minuto del último día de trabajo de la semana desde el que se prepara su resumen (990 son las 16:30).')"
    )


def downgrade() -> None:
    op.execute("DELETE FROM settings WHERE key IN ('risk_mail_at', 'week_mail_at')")
    op.execute("DELETE FROM outbound_mails WHERE kind <> 'hoja'")
    op.drop_constraint("uq_outbound_mails_kind_day", "outbound_mails", type_="unique")
    op.create_unique_constraint(op.f("uq_outbound_mails_day"), "outbound_mails", ["day"])
    op.drop_constraint(op.f("ck_outbound_mails_kind"), "outbound_mails", type_="check")
    op.drop_column("outbound_mails", "kind")
