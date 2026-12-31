"""mantenimiento: máquinas y órdenes de trabajo"""

import sqlalchemy as sa
from alembic import op

revision = "0011"
down_revision = "0010"
branch_labels = None
depends_on = None


def upgrade() -> None:
    op.create_table('machines',
    sa.Column('id', sa.Integer(), nullable=False),
    sa.Column('code', sa.String(), nullable=False),
    sa.Column('name', sa.String(), nullable=False),
    sa.Column('area_id', sa.Integer(), nullable=True),
    sa.Column('every_days', sa.Integer(), nullable=True),
    sa.Column('due_from', sa.Date(), nullable=True),
    sa.Column('active', sa.Boolean(), server_default='true', nullable=False),
    sa.CheckConstraint("btrim(code) <> ''", name=op.f('ck_machines_code')),
    sa.CheckConstraint("btrim(name) <> ''", name=op.f('ck_machines_name')),
    sa.CheckConstraint('(every_days IS NULL) = (due_from IS NULL)', name=op.f('ck_machines_due_from')),
    sa.CheckConstraint('every_days > 0', name=op.f('ck_machines_every_days')),
    sa.ForeignKeyConstraint(['area_id'], ['areas.id'], name=op.f('fk_machines_area_id')),
    sa.PrimaryKeyConstraint('id', name=op.f('pk_machines')),
    sa.UniqueConstraint('code', name=op.f('uq_machines_code'))
    )
    op.create_index(op.f('ix_machines_area_id'), 'machines', ['area_id'], unique=False)
    op.create_table('maintenance_orders',
    sa.Column('id', sa.Integer(), nullable=False),
    sa.Column('number', sa.String(), nullable=False),
    sa.Column('machine_id', sa.Integer(), nullable=False),
    sa.Column('kind', sa.String(), nullable=False),
    sa.Column('problem', sa.String(), nullable=False),
    sa.Column('stops', sa.Boolean(), nullable=False),
    sa.Column('planned_on', sa.Date(), nullable=False),
    sa.Column('status', sa.String(), server_default='pendiente', nullable=False),
    sa.Column('solution', sa.String(), server_default='', nullable=False),
    sa.Column('opened_at', sa.DateTime(), nullable=False),
    sa.Column('opened_by', sa.String(), nullable=False),
    sa.Column('closed_at', sa.DateTime(), nullable=True),
    sa.Column('closed_by', sa.String(), server_default='', nullable=False),
    sa.CheckConstraint("(status IN ('cerrada', 'anulada')) = (closed_at IS NOT NULL)", name=op.f('ck_maintenance_orders_closed')),
    sa.CheckConstraint("btrim(problem) <> ''", name=op.f('ck_maintenance_orders_problem')),
    sa.CheckConstraint("kind IN ('preventivo', 'correctivo')", name=op.f('ck_maintenance_orders_kind')),
    sa.CheckConstraint("status IN ('pendiente', 'en_curso', 'cerrada', 'anulada')", name=op.f('ck_maintenance_orders_status')),
    sa.CheckConstraint("status NOT IN ('cerrada', 'anulada') OR solution <> ''", name=op.f('ck_maintenance_orders_solution')),
    sa.ForeignKeyConstraint(['machine_id'], ['machines.id'], name=op.f('fk_maintenance_orders_machine_id')),
    sa.PrimaryKeyConstraint('id', name=op.f('pk_maintenance_orders')),
    sa.UniqueConstraint('number', name=op.f('uq_maintenance_orders_number'))
    )
    op.create_index(op.f('ix_maintenance_orders_machine_id'), 'maintenance_orders', ['machine_id'], unique=False)
    for table in ("machines", "maintenance_orders"):
        op.execute(f"CREATE TRIGGER log AFTER INSERT OR UPDATE OR DELETE ON {table} FOR EACH ROW EXECUTE FUNCTION log_row()")


def downgrade() -> None:
    op.drop_table("maintenance_orders")
    op.drop_table("machines")
