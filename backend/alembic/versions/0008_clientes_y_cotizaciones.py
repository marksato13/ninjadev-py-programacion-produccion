"""clientes y cotizaciones"""

import sqlalchemy as sa
from alembic import op

revision = "0008"
down_revision = "0007"
branch_labels = None
depends_on = None


def upgrade() -> None:
    op.create_table('customers',
    sa.Column('id', sa.Integer(), nullable=False),
    sa.Column('name', sa.String(), nullable=False),
    sa.Column('address', sa.String(), server_default='', nullable=False),
    sa.Column('notes', sa.String(), server_default='', nullable=False),
    sa.Column('active', sa.Boolean(), server_default='true', nullable=False),
    sa.CheckConstraint("btrim(name) <> ''", name=op.f('ck_customers_name')),
    sa.PrimaryKeyConstraint('id', name=op.f('pk_customers')),
    sa.UniqueConstraint('name', name=op.f('uq_customers_name'))
    )
    op.create_table('contacts',
    sa.Column('id', sa.Integer(), nullable=False),
    sa.Column('customer_id', sa.Integer(), nullable=False),
    sa.Column('name', sa.String(), nullable=False),
    sa.Column('job', sa.String(), server_default='', nullable=False),
    sa.Column('email', sa.String(), server_default='', nullable=False),
    sa.Column('phone', sa.String(), server_default='', nullable=False),
    sa.CheckConstraint("email <> '' OR phone <> ''", name=op.f('ck_contacts_contact')),
    sa.ForeignKeyConstraint(['customer_id'], ['customers.id'], name=op.f('fk_contacts_customer_id')),
    sa.PrimaryKeyConstraint('id', name=op.f('pk_contacts'))
    )
    op.create_index(op.f('ix_contacts_customer_id'), 'contacts', ['customer_id'], unique=False)
    op.create_table('quotes',
    sa.Column('id', sa.Integer(), nullable=False),
    sa.Column('number', sa.String(), nullable=False),
    sa.Column('customer_id', sa.Integer(), nullable=False),
    sa.Column('request_id', sa.Integer(), nullable=True),
    sa.Column('order_id', sa.Integer(), nullable=True),
    sa.Column('created_on', sa.Date(), nullable=False),
    sa.Column('valid_until', sa.Date(), nullable=False),
    sa.Column('delivery_days', sa.Integer(), nullable=True),
    sa.Column('tax_pct', sa.Numeric(precision=5, scale=2), nullable=False),
    sa.Column('status', sa.String(), server_default='borrador', nullable=False),
    sa.Column('reason', sa.String(), server_default='', nullable=False),
    sa.Column('notes', sa.String(), server_default='', nullable=False),
    sa.CheckConstraint("(status = 'pedido') = (order_id IS NOT NULL)", name=op.f('ck_quotes_order')),
    sa.CheckConstraint("status <> 'rechazada' OR reason <> ''", name=op.f('ck_quotes_reason')),
    sa.CheckConstraint("status IN ('borrador', 'enviada', 'aceptada', 'rechazada', 'pedido')", name=op.f('ck_quotes_status')),
    sa.CheckConstraint('tax_pct BETWEEN 0 AND 100', name=op.f('ck_quotes_tax')),
    sa.CheckConstraint('valid_until >= created_on', name=op.f('ck_quotes_valid')),
    sa.ForeignKeyConstraint(['customer_id'], ['customers.id'], name=op.f('fk_quotes_customer_id')),
    sa.ForeignKeyConstraint(['order_id'], ['customer_orders.id'], name=op.f('fk_quotes_order_id')),
    sa.ForeignKeyConstraint(['request_id'], ['sales_requests.id'], name=op.f('fk_quotes_request_id')),
    sa.PrimaryKeyConstraint('id', name=op.f('pk_quotes')),
    sa.UniqueConstraint('number', name=op.f('uq_quotes_number')),
    sa.UniqueConstraint('order_id', name=op.f('uq_quotes_order_id')),
    sa.UniqueConstraint('request_id', name=op.f('uq_quotes_request_id'))
    )
    op.create_index(op.f('ix_quotes_customer_id'), 'quotes', ['customer_id'], unique=False)
    op.create_table('quote_lines',
    sa.Column('id', sa.Integer(), nullable=False),
    sa.Column('quote_id', sa.Integer(), nullable=False),
    sa.Column('position', sa.Integer(), nullable=False),
    sa.Column('product', sa.String(), nullable=False),
    sa.Column('quantity', sa.Integer(), nullable=False),
    sa.Column('unit_price', sa.Numeric(precision=12, scale=2), nullable=False),
    sa.CheckConstraint("btrim(product) <> ''", name=op.f('ck_quote_lines_product')),
    sa.CheckConstraint('quantity > 0', name=op.f('ck_quote_lines_quantity')),
    sa.CheckConstraint('unit_price >= 0', name=op.f('ck_quote_lines_price')),
    sa.ForeignKeyConstraint(['quote_id'], ['quotes.id'], name=op.f('fk_quote_lines_quote_id')),
    sa.PrimaryKeyConstraint('id', name=op.f('pk_quote_lines'))
    )
    op.create_index(op.f('ix_quote_lines_quote_id'), 'quote_lines', ['quote_id'], unique=False)
    # customers y contacts no se anotan fila a fila: son datos personales y el registro no se borra.
    for table in ("quotes", "quote_lines"):
        op.execute(f"CREATE TRIGGER log AFTER INSERT OR UPDATE OR DELETE ON {table} FOR EACH ROW EXECUTE FUNCTION log_row()")
    op.execute(
        "INSERT INTO settings (key, value, question, description) VALUES "
        "('quote_tax_pct', '18', NULL, 'Impuesto que se suma a las cotizaciones nuevas, en porcentaje.')"
    )


def downgrade() -> None:
    op.execute("DELETE FROM settings WHERE key = 'quote_tax_pct'")
    for table in ("quote_lines", "quotes", "contacts", "customers"):
        op.drop_table(table)
