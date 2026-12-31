"""calidad y despacho: lista de revisión, inspecciones, no conformidades, salidas, cuadrillas e instalaciones"""

import sqlalchemy as sa
from alembic import op

revision = "0010"
down_revision = "0009"
branch_labels = None
depends_on = None

LOGGED = ("check_items", "inspections", "inspection_results", "nonconformities", "dispatch_lines")


def upgrade() -> None:
    op.create_table('crews',
    sa.Column('id', sa.Integer(), nullable=False),
    sa.Column('name', sa.String(), nullable=False),
    sa.Column('lead', sa.String(), server_default='', nullable=False),
    sa.Column('phone', sa.String(), server_default='', nullable=False),
    sa.Column('active', sa.Boolean(), server_default='true', nullable=False),
    sa.CheckConstraint("btrim(name) <> ''", name=op.f('ck_crews_name')),
    sa.PrimaryKeyConstraint('id', name=op.f('pk_crews')),
    sa.UniqueConstraint('name', name=op.f('uq_crews_name'))
    )
    op.create_table('check_items',
    sa.Column('id', sa.Integer(), nullable=False),
    sa.Column('family_id', sa.Integer(), nullable=True),
    sa.Column('text', sa.String(), nullable=False),
    sa.Column('active', sa.Boolean(), server_default='true', nullable=False),
    sa.CheckConstraint("btrim(text) <> ''", name=op.f('ck_check_items_text')),
    sa.ForeignKeyConstraint(['family_id'], ['product_families.id'], name=op.f('fk_check_items_family_id')),
    sa.PrimaryKeyConstraint('id', name=op.f('pk_check_items'))
    )
    op.create_index(op.f('ix_check_items_family_id'), 'check_items', ['family_id'], unique=False)
    op.create_table('dispatches',
    sa.Column('id', sa.Integer(), nullable=False),
    sa.Column('number', sa.String(), nullable=False),
    sa.Column('order_id', sa.Integer(), nullable=False),
    sa.Column('planned_on', sa.Date(), nullable=False),
    sa.Column('address', sa.String(), nullable=False),
    sa.Column('receiver', sa.String(), server_default='', nullable=False),
    sa.Column('transport', sa.String(), server_default='', nullable=False),
    sa.Column('notes', sa.String(), server_default='', nullable=False),
    sa.Column('status', sa.String(), server_default='programado', nullable=False),
    sa.Column('reason', sa.String(), server_default='', nullable=False),
    sa.Column('delivered_on', sa.Date(), nullable=True),
    sa.Column('received_by', sa.String(), server_default='', nullable=False),
    sa.CheckConstraint("(status = 'entregado') = (delivered_on IS NOT NULL)", name=op.f('ck_dispatches_delivered')),
    sa.CheckConstraint("btrim(address) <> ''", name=op.f('ck_dispatches_address')),
    sa.CheckConstraint("status <> 'anulado' OR reason <> ''", name=op.f('ck_dispatches_reason')),
    sa.CheckConstraint("status IN ('programado', 'en_ruta', 'entregado', 'anulado')", name=op.f('ck_dispatches_status')),
    sa.ForeignKeyConstraint(['order_id'], ['customer_orders.id'], name=op.f('fk_dispatches_order_id')),
    sa.PrimaryKeyConstraint('id', name=op.f('pk_dispatches')),
    sa.UniqueConstraint('number', name=op.f('uq_dispatches_number'))
    )
    op.create_index(op.f('ix_dispatches_order_id'), 'dispatches', ['order_id'], unique=False)
    op.create_table('dispatch_lines',
    sa.Column('id', sa.Integer(), nullable=False),
    sa.Column('dispatch_id', sa.Integer(), nullable=False),
    sa.Column('line_id', sa.Integer(), nullable=False),
    sa.Column('quantity', sa.Integer(), nullable=False),
    sa.CheckConstraint('quantity > 0', name=op.f('ck_dispatch_lines_quantity')),
    sa.ForeignKeyConstraint(['dispatch_id'], ['dispatches.id'], name=op.f('fk_dispatch_lines_dispatch_id')),
    sa.ForeignKeyConstraint(['line_id'], ['order_lines.id'], name=op.f('fk_dispatch_lines_line_id')),
    sa.PrimaryKeyConstraint('id', name=op.f('pk_dispatch_lines')),
    sa.UniqueConstraint('dispatch_id', 'line_id', name=op.f('uq_dispatch_lines_dispatch_id_line_id'))
    )
    op.create_index(op.f('ix_dispatch_lines_line_id'), 'dispatch_lines', ['line_id'], unique=False)
    op.create_table('inspections',
    sa.Column('id', sa.Integer(), nullable=False),
    sa.Column('line_id', sa.Integer(), nullable=False),
    sa.Column('quantity', sa.Integer(), nullable=False),
    sa.Column('passed', sa.Integer(), nullable=False),
    sa.Column('at', sa.DateTime(), nullable=False),
    sa.Column('who', sa.String(), nullable=False),
    sa.Column('note', sa.String(), server_default='', nullable=False),
    sa.CheckConstraint('quantity > 0 AND passed BETWEEN 0 AND quantity', name=op.f('ck_inspections_passed')),
    sa.ForeignKeyConstraint(['line_id'], ['order_lines.id'], name=op.f('fk_inspections_line_id')),
    sa.PrimaryKeyConstraint('id', name=op.f('pk_inspections'))
    )
    op.create_index(op.f('ix_inspections_line_id'), 'inspections', ['line_id'], unique=False)
    op.create_table('installations',
    sa.Column('id', sa.Integer(), nullable=False),
    sa.Column('number', sa.String(), nullable=False),
    sa.Column('dispatch_id', sa.Integer(), nullable=False),
    sa.Column('crew_id', sa.Integer(), nullable=False),
    sa.Column('starts_on', sa.Date(), nullable=False),
    sa.Column('ends_on', sa.Date(), nullable=False),
    sa.Column('status', sa.String(), server_default='programada', nullable=False),
    sa.Column('reason', sa.String(), server_default='', nullable=False),
    sa.Column('notes', sa.String(), server_default='', nullable=False),
    sa.Column('finished_on', sa.Date(), nullable=True),
    sa.Column('accepted_by', sa.String(), server_default='', nullable=False),
    sa.CheckConstraint("(status = 'terminada') = (finished_on IS NOT NULL)", name=op.f('ck_installations_finished')),
    sa.CheckConstraint("status <> 'anulada' OR reason <> ''", name=op.f('ck_installations_reason')),
    sa.CheckConstraint("status IN ('programada', 'en_curso', 'terminada', 'anulada')", name=op.f('ck_installations_status')),
    sa.CheckConstraint('ends_on >= starts_on', name=op.f('ck_installations_dates')),
    sa.ForeignKeyConstraint(['crew_id'], ['crews.id'], name=op.f('fk_installations_crew_id')),
    sa.ForeignKeyConstraint(['dispatch_id'], ['dispatches.id'], name=op.f('fk_installations_dispatch_id')),
    sa.PrimaryKeyConstraint('id', name=op.f('pk_installations')),
    sa.UniqueConstraint('number', name=op.f('uq_installations_number'))
    )
    op.create_index(op.f('ix_installations_crew_id'), 'installations', ['crew_id'], unique=False)
    op.create_index('uq_installations_dispatch_id', 'installations', ['dispatch_id'], unique=True, postgresql_where=sa.text("status <> 'anulada'"))
    op.create_table('inspection_results',
    sa.Column('id', sa.Integer(), nullable=False),
    sa.Column('inspection_id', sa.Integer(), nullable=False),
    sa.Column('text', sa.String(), nullable=False),
    sa.Column('ok', sa.Boolean(), nullable=False),
    sa.ForeignKeyConstraint(['inspection_id'], ['inspections.id'], name=op.f('fk_inspection_results_inspection_id')),
    sa.PrimaryKeyConstraint('id', name=op.f('pk_inspection_results')),
    sa.UniqueConstraint('inspection_id', 'text', name=op.f('uq_inspection_results_inspection_id_text'))
    )
    op.create_table('nonconformities',
    sa.Column('id', sa.Integer(), nullable=False),
    sa.Column('number', sa.String(), nullable=False),
    sa.Column('inspection_id', sa.Integer(), nullable=False),
    sa.Column('quantity', sa.Integer(), nullable=False),
    sa.Column('problem', sa.String(), nullable=False),
    sa.Column('outcome', sa.String(), nullable=True),
    sa.Column('resolution', sa.String(), server_default='', nullable=False),
    sa.Column('closed_at', sa.DateTime(), nullable=True),
    sa.Column('closed_by', sa.String(), server_default='', nullable=False),
    sa.CheckConstraint("btrim(problem) <> ''", name=op.f('ck_nonconformities_problem')),
    sa.CheckConstraint("outcome IN ('reparado', 'aceptado', 'descartado')", name=op.f('ck_nonconformities_outcome')),
    sa.CheckConstraint('(outcome IS NULL) = (closed_at IS NULL)', name=op.f('ck_nonconformities_closed')),
    sa.CheckConstraint('quantity > 0', name=op.f('ck_nonconformities_quantity')),
    sa.ForeignKeyConstraint(['inspection_id'], ['inspections.id'], name=op.f('fk_nonconformities_inspection_id')),
    sa.PrimaryKeyConstraint('id', name=op.f('pk_nonconformities')),
    sa.UniqueConstraint('inspection_id', name=op.f('uq_nonconformities_inspection_id')),
    sa.UniqueConstraint('number', name=op.f('uq_nonconformities_number'))
    )
    # crews, dispatches e installations no se anotan fila a fila: llevan los datos de una persona.
    for table in LOGGED:
        op.execute(f"CREATE TRIGGER log AFTER INSERT OR UPDATE OR DELETE ON {table} FOR EACH ROW EXECUTE FUNCTION log_row()")


def downgrade() -> None:
    for table in ("nonconformities", "inspection_results", "installations", "inspections", "dispatch_lines", "dispatches", "check_items", "crews"):
        op.drop_table(table)
