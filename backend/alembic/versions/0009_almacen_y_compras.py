"""almacén y compras: materiales, movimientos, reservas, proveedores, requerimientos y órdenes"""

import sqlalchemy as sa
from alembic import op

revision = "0009"
down_revision = "0008"
branch_labels = None
depends_on = None

LOGGED = ("materials", "stock_moves", "reservations", "purchase_orders", "purchase_lines", "receipts", "purchase_requests")


def upgrade() -> None:
    op.create_table('materials',
    sa.Column('id', sa.Integer(), nullable=False),
    sa.Column('code', sa.String(), nullable=False),
    sa.Column('name', sa.String(), nullable=False),
    sa.Column('unit', sa.String(), nullable=False),
    sa.Column('place', sa.String(), server_default='', nullable=False),
    sa.Column('min_stock', sa.Numeric(precision=12, scale=2), server_default='0', nullable=False),
    sa.Column('active', sa.Boolean(), server_default='true', nullable=False),
    sa.CheckConstraint("btrim(code) <> ''", name=op.f('ck_materials_code')),
    sa.CheckConstraint("btrim(name) <> ''", name=op.f('ck_materials_name')),
    sa.CheckConstraint("btrim(unit) <> ''", name=op.f('ck_materials_unit')),
    sa.CheckConstraint('min_stock >= 0', name=op.f('ck_materials_min_stock')),
    sa.PrimaryKeyConstraint('id', name=op.f('pk_materials')),
    sa.UniqueConstraint('code', name=op.f('uq_materials_code'))
    )
    op.create_table('suppliers',
    sa.Column('id', sa.Integer(), nullable=False),
    sa.Column('name', sa.String(), nullable=False),
    sa.Column('supplies', sa.String(), server_default='', nullable=False),
    sa.Column('contact', sa.String(), server_default='', nullable=False),
    sa.Column('email', sa.String(), server_default='', nullable=False),
    sa.Column('phone', sa.String(), server_default='', nullable=False),
    sa.Column('active', sa.Boolean(), server_default='true', nullable=False),
    sa.CheckConstraint("btrim(name) <> ''", name=op.f('ck_suppliers_name')),
    sa.PrimaryKeyConstraint('id', name=op.f('pk_suppliers')),
    sa.UniqueConstraint('name', name=op.f('uq_suppliers_name'))
    )
    op.create_table('purchase_orders',
    sa.Column('id', sa.Integer(), nullable=False),
    sa.Column('number', sa.String(), nullable=False),
    sa.Column('supplier_id', sa.Integer(), nullable=False),
    sa.Column('created_on', sa.Date(), nullable=False),
    sa.Column('expected_on', sa.Date(), nullable=False),
    sa.Column('status', sa.String(), server_default='emitida', nullable=False),
    sa.Column('reason', sa.String(), server_default='', nullable=False),
    sa.Column('notes', sa.String(), server_default='', nullable=False),
    sa.CheckConstraint("status <> 'anulada' OR reason <> ''", name=op.f('ck_purchase_orders_reason')),
    sa.CheckConstraint("status IN ('emitida', 'recibida', 'anulada')", name=op.f('ck_purchase_orders_status')),
    sa.CheckConstraint('expected_on >= created_on', name=op.f('ck_purchase_orders_expected')),
    sa.ForeignKeyConstraint(['supplier_id'], ['suppliers.id'], name=op.f('fk_purchase_orders_supplier_id')),
    sa.PrimaryKeyConstraint('id', name=op.f('pk_purchase_orders')),
    sa.UniqueConstraint('number', name=op.f('uq_purchase_orders_number'))
    )
    op.create_index(op.f('ix_purchase_orders_supplier_id'), 'purchase_orders', ['supplier_id'], unique=False)
    op.create_table('purchase_lines',
    sa.Column('id', sa.Integer(), nullable=False),
    sa.Column('order_id', sa.Integer(), nullable=False),
    sa.Column('material_id', sa.Integer(), nullable=False),
    sa.Column('quantity', sa.Numeric(precision=12, scale=2), nullable=False),
    sa.Column('unit_price', sa.Numeric(precision=12, scale=2), nullable=False),
    sa.CheckConstraint('quantity > 0', name=op.f('ck_purchase_lines_quantity')),
    sa.CheckConstraint('unit_price >= 0', name=op.f('ck_purchase_lines_price')),
    sa.ForeignKeyConstraint(['material_id'], ['materials.id'], name=op.f('fk_purchase_lines_material_id')),
    sa.ForeignKeyConstraint(['order_id'], ['purchase_orders.id'], name=op.f('fk_purchase_lines_order_id')),
    sa.PrimaryKeyConstraint('id', name=op.f('pk_purchase_lines')),
    sa.UniqueConstraint('order_id', 'material_id', name=op.f('uq_purchase_lines_order_id_material_id'))
    )
    op.create_index(op.f('ix_purchase_lines_material_id'), 'purchase_lines', ['material_id'], unique=False)
    op.create_table('reservations',
    sa.Column('id', sa.Integer(), nullable=False),
    sa.Column('material_id', sa.Integer(), nullable=False),
    sa.Column('line_id', sa.Integer(), nullable=False),
    sa.Column('quantity', sa.Numeric(precision=12, scale=2), nullable=False),
    sa.Column('issued', sa.Numeric(precision=12, scale=2), server_default='0', nullable=False),
    sa.CheckConstraint('issued >= 0', name=op.f('ck_reservations_issued')),
    sa.CheckConstraint('quantity > 0', name=op.f('ck_reservations_quantity')),
    sa.ForeignKeyConstraint(['line_id'], ['order_lines.id'], name=op.f('fk_reservations_line_id')),
    sa.ForeignKeyConstraint(['material_id'], ['materials.id'], name=op.f('fk_reservations_material_id')),
    sa.PrimaryKeyConstraint('id', name=op.f('pk_reservations')),
    sa.UniqueConstraint('material_id', 'line_id', name=op.f('uq_reservations_material_id_line_id'))
    )
    op.create_index(op.f('ix_reservations_line_id'), 'reservations', ['line_id'], unique=False)
    op.create_table('stock_moves',
    sa.Column('id', sa.Integer(), nullable=False),
    sa.Column('material_id', sa.Integer(), nullable=False),
    sa.Column('kind', sa.String(), nullable=False),
    sa.Column('quantity', sa.Numeric(precision=12, scale=2), nullable=False),
    sa.Column('line_id', sa.Integer(), nullable=True),
    sa.Column('at', sa.DateTime(), nullable=False),
    sa.Column('who', sa.String(), nullable=False),
    sa.Column('note', sa.String(), server_default='', nullable=False),
    sa.CheckConstraint("(kind = 'entrada' AND quantity > 0) OR (kind = 'salida' AND quantity < 0) OR kind = 'conteo'", name=op.f('ck_stock_moves_sign')),
    sa.CheckConstraint("kind IN ('entrada', 'salida', 'conteo')", name=op.f('ck_stock_moves_kind')),
    sa.ForeignKeyConstraint(['line_id'], ['order_lines.id'], name=op.f('fk_stock_moves_line_id')),
    sa.ForeignKeyConstraint(['material_id'], ['materials.id'], name=op.f('fk_stock_moves_material_id')),
    sa.PrimaryKeyConstraint('id', name=op.f('pk_stock_moves'))
    )
    op.create_index(op.f('ix_stock_moves_line_id'), 'stock_moves', ['line_id'], unique=False)
    op.create_index(op.f('ix_stock_moves_material_id'), 'stock_moves', ['material_id'], unique=False)
    op.create_table('purchase_requests',
    sa.Column('id', sa.Integer(), nullable=False),
    sa.Column('material_id', sa.Integer(), nullable=False),
    sa.Column('quantity', sa.Numeric(precision=12, scale=2), nullable=False),
    sa.Column('needed_by', sa.Date(), nullable=True),
    sa.Column('note', sa.String(), server_default='', nullable=False),
    sa.Column('who', sa.String(), nullable=False),
    sa.Column('asked_at', sa.DateTime(), nullable=False),
    sa.Column('status', sa.String(), server_default='pendiente', nullable=False),
    sa.Column('reason', sa.String(), server_default='', nullable=False),
    sa.Column('purchase_line_id', sa.Integer(), nullable=True),
    sa.CheckConstraint("(status IN ('en_orden', 'atendido')) = (purchase_line_id IS NOT NULL)", name=op.f('ck_purchase_requests_ordered')),
    sa.CheckConstraint("status <> 'rechazado' OR reason <> ''", name=op.f('ck_purchase_requests_reason')),
    sa.CheckConstraint("status IN ('pendiente', 'en_orden', 'atendido', 'rechazado')", name=op.f('ck_purchase_requests_status')),
    sa.CheckConstraint('quantity > 0', name=op.f('ck_purchase_requests_quantity')),
    sa.ForeignKeyConstraint(['material_id'], ['materials.id'], name=op.f('fk_purchase_requests_material_id')),
    sa.ForeignKeyConstraint(['purchase_line_id'], ['purchase_lines.id'], name=op.f('fk_purchase_requests_purchase_line_id')),
    sa.PrimaryKeyConstraint('id', name=op.f('pk_purchase_requests'))
    )
    op.create_index(op.f('ix_purchase_requests_material_id'), 'purchase_requests', ['material_id'], unique=False)
    op.create_index(op.f('ix_purchase_requests_purchase_line_id'), 'purchase_requests', ['purchase_line_id'], unique=False)
    op.create_table('receipts',
    sa.Column('id', sa.Integer(), nullable=False),
    sa.Column('purchase_line_id', sa.Integer(), nullable=False),
    sa.Column('quantity', sa.Numeric(precision=12, scale=2), nullable=False),
    sa.Column('received_on', sa.Date(), nullable=False),
    sa.Column('note', sa.String(), server_default='', nullable=False),
    sa.CheckConstraint('quantity > 0', name=op.f('ck_receipts_quantity')),
    sa.ForeignKeyConstraint(['purchase_line_id'], ['purchase_lines.id'], name=op.f('fk_receipts_purchase_line_id')),
    sa.PrimaryKeyConstraint('id', name=op.f('pk_receipts'))
    )
    op.create_index(op.f('ix_receipts_purchase_line_id'), 'receipts', ['purchase_line_id'], unique=False)
    # suppliers no se anota fila a fila: lleva los datos de una persona.
    for table in LOGGED:
        op.execute(f"CREATE TRIGGER log AFTER INSERT OR UPDATE OR DELETE ON {table} FOR EACH ROW EXECUTE FUNCTION log_row()")


def downgrade() -> None:
    for table in ("receipts", "purchase_requests", "stock_moves", "reservations", "purchase_lines", "purchase_orders", "suppliers", "materials"):
        op.drop_table(table)
