"""correo: bandeja de entrada con borradores y hoja del día preparada

La hora de la hoja es provisional: pregunta 25 de docs/02-preguntas.md.
"""

import sqlalchemy as sa
from alembic import op
from sqlalchemy.dialects import postgresql

revision = "0003"
down_revision = "0002"
branch_labels = None
depends_on = None


def upgrade() -> None:
    op.create_table('inbound_mails',
    sa.Column('id', sa.Integer(), nullable=False),
    sa.Column('message_id', sa.String(), nullable=False),
    sa.Column('received_at', sa.DateTime(timezone=True), nullable=False),
    sa.Column('sender', sa.String(), nullable=False),
    sa.Column('subject', sa.String(), nullable=False),
    sa.Column('body', sa.String(), nullable=False),
    sa.Column('problems', postgresql.JSONB(), nullable=False),
    sa.Column('read_with', sa.String(), nullable=False),
    sa.Column('draft', postgresql.JSONB(none_as_null=True), nullable=True),
    sa.Column('discarded', sa.Boolean(), server_default='false', nullable=False),
    sa.Column('order_number', sa.String(), nullable=True),
    sa.CheckConstraint("read_with IN ('tabla', 'ia', 'nada')", name=op.f('ck_inbound_mails_read_with')),
    sa.PrimaryKeyConstraint('id', name=op.f('pk_inbound_mails')),
    sa.UniqueConstraint('message_id', name=op.f('uq_inbound_mails_message_id'))
    )
    op.create_table('outbound_mails',
    sa.Column('id', sa.Integer(), nullable=False),
    sa.Column('day', sa.Date(), nullable=False),
    sa.Column('prepared_at', sa.DateTime(timezone=True), nullable=False),
    sa.Column('subject', sa.String(), nullable=False),
    sa.Column('body', sa.String(), nullable=False),
    sa.PrimaryKeyConstraint('id', name=op.f('pk_outbound_mails')),
    sa.UniqueConstraint('day', name=op.f('uq_outbound_mails_day'))
    )
    op.execute(
        "INSERT INTO settings (key, value, question, description) VALUES "
        "('sheet_mail_at', '990', 25, 'Minuto del día desde el que se prepara la hoja del día siguiente (990 son las 16:30).')"
    )


def downgrade() -> None:
    op.execute("DELETE FROM settings WHERE key = 'sheet_mail_at'")
    op.drop_table('outbound_mails')
    op.drop_table('inbound_mails')
