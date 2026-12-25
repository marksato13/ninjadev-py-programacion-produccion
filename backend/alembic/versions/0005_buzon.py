"""correo: remitentes autorizados, plazo de borrado y estado del buzón

El plazo entra en 0, sin decidir: lo pone la empresa (pregunta 25 de docs/02-preguntas.md).
"""

import sqlalchemy as sa
from alembic import op

revision = "0005"
down_revision = "0004"
branch_labels = None
depends_on = None


def upgrade() -> None:
    op.create_table('mail_senders',
    sa.Column('id', sa.Integer(), nullable=False),
    sa.Column('address', sa.String(), nullable=False),
    sa.PrimaryKeyConstraint('id', name=op.f('pk_mail_senders')),
    sa.UniqueConstraint('address', name=op.f('uq_mail_senders_address'))
    )
    op.execute("CREATE TRIGGER log AFTER INSERT OR UPDATE OR DELETE ON mail_senders FOR EACH ROW EXECUTE FUNCTION log_row()")
    op.create_table('mailbox_checks',
    sa.Column('id', sa.Integer(), nullable=False),
    sa.Column('checked_at', sa.DateTime(timezone=True), nullable=False),
    sa.Column('read_at', sa.DateTime(timezone=True), nullable=True),
    sa.Column('problem', sa.String(), nullable=False),
    sa.CheckConstraint('id = 1', name=op.f('ck_mailbox_checks_single')),
    sa.PrimaryKeyConstraint('id', name=op.f('pk_mailbox_checks'))
    )
    op.execute(
        "INSERT INTO settings (key, value, question, description) VALUES "
        "('mail_days', '0', 25, 'Días que se guarda un correo recibido antes de borrarlo. 0 es sin decidir: no se lee ningún buzón.')"
    )


def downgrade() -> None:
    op.execute("DELETE FROM settings WHERE key = 'mail_days'")
    op.drop_table('mailbox_checks')
    op.drop_table('mail_senders')
