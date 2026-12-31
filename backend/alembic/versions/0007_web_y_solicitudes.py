"""web pública y solicitudes de venta"""

import sqlalchemy as sa
from alembic import op
from sqlalchemy.dialects import postgresql

revision = "0007"
down_revision = "0006"
branch_labels = None
depends_on = None

CATEGORIES = [
    ("vertical", "Señalización vertical", "Señales, paneles y postes que se leen al lado de la vía o sobre ella."),
    ("horizontal", "Señalización horizontal", "Líneas, símbolos y marcas sobre el pavimento."),
    ("contencion", "Sistemas de contención", "Barreras y terminales que protegen cuando algo sale mal."),
    ("seguridad", "Señales de seguridad", "Prohibición, advertencia, obligación y evacuación en locales y plantas."),
    ("industrial", "Señalización industrial", "Minería, tuberías y transporte de materiales de riesgo."),
    ("estacionamientos", "Estacionamientos", "Todo lo que ordena una playa o un sótano."),
]


def upgrade() -> None:
    categories = op.create_table('web_categories',
    sa.Column('id', sa.Integer(), nullable=False),
    sa.Column('code', sa.String(), nullable=False),
    sa.Column('name', sa.String(), nullable=False),
    sa.Column('summary', sa.String(), nullable=False),
    sa.Column('position', sa.Integer(), nullable=False),
    sa.PrimaryKeyConstraint('id', name=op.f('pk_web_categories')),
    sa.UniqueConstraint('code', name=op.f('uq_web_categories_code')),
    sa.UniqueConstraint('name', name=op.f('uq_web_categories_name'))
    )
    op.create_table('web_products',
    sa.Column('id', sa.Integer(), nullable=False),
    sa.Column('category_id', sa.Integer(), nullable=False),
    sa.Column('slug', sa.String(), nullable=False),
    sa.Column('name', sa.String(), nullable=False),
    sa.Column('drawing', sa.String(), nullable=False),
    sa.Column('summary', sa.String(), nullable=False),
    sa.Column('detail', sa.String(), nullable=False),
    sa.Column('uses', postgresql.ARRAY(sa.TEXT()), nullable=False),
    sa.Column('published', sa.Boolean(), nullable=False),
    sa.CheckConstraint("slug ~ '^[a-z0-9]+(-[a-z0-9]+)*$'", name=op.f('ck_web_products_slug')),
    sa.ForeignKeyConstraint(['category_id'], ['web_categories.id'], name=op.f('fk_web_products_category_id')),
    sa.PrimaryKeyConstraint('id', name=op.f('pk_web_products')),
    sa.UniqueConstraint('name', name=op.f('uq_web_products_name')),
    sa.UniqueConstraint('slug', name=op.f('uq_web_products_slug'))
    )
    op.create_table('web_articles',
    sa.Column('id', sa.Integer(), nullable=False),
    sa.Column('slug', sa.String(), nullable=False),
    sa.Column('title', sa.String(), nullable=False),
    sa.Column('drawing', sa.String(), nullable=False),
    sa.Column('summary', sa.String(), nullable=False),
    sa.Column('body', sa.String(), nullable=False),
    sa.Column('published_on', sa.Date(), nullable=True),
    sa.CheckConstraint("slug ~ '^[a-z0-9]+(-[a-z0-9]+)*$'", name=op.f('ck_web_articles_slug')),
    sa.PrimaryKeyConstraint('id', name=op.f('pk_web_articles')),
    sa.UniqueConstraint('slug', name=op.f('uq_web_articles_slug'))
    )
    op.create_table('sales_requests',
    sa.Column('id', sa.Integer(), nullable=False),
    sa.Column('received_at', sa.DateTime(timezone=True), nullable=False),
    sa.Column('name', sa.String(), nullable=False),
    sa.Column('company', sa.String(), nullable=False),
    sa.Column('email', sa.String(), nullable=False),
    sa.Column('phone', sa.String(), nullable=False),
    sa.Column('product', sa.String(), nullable=False),
    sa.Column('message', sa.String(), nullable=False),
    sa.Column('status', sa.String(), server_default='nueva', nullable=False),
    sa.Column('reason', sa.String(), server_default='', nullable=False),
    sa.CheckConstraint("status IN ('nueva', 'en_curso', 'cotizada', 'descartada')", name=op.f('ck_sales_requests_status')),
    sa.CheckConstraint("email <> '' OR phone <> ''", name=op.f('ck_sales_requests_contact')),
    sa.CheckConstraint("status <> 'descartada' OR reason <> ''", name=op.f('ck_sales_requests_reason')),
    sa.PrimaryKeyConstraint('id', name=op.f('pk_sales_requests'))
    )
    op.create_index(op.f('ix_sales_requests_received_at'), 'sales_requests', ['received_at'], unique=False)
    op.bulk_insert(categories, [{"code": c, "name": n, "summary": s, "position": i} for i, (c, n, s) in enumerate(CATEGORIES)])
    for table in ("web_products", "web_articles"):
        op.execute(f"CREATE TRIGGER log AFTER INSERT OR UPDATE OR DELETE ON {table} FOR EACH ROW EXECUTE FUNCTION log_row()")


def downgrade() -> None:
    for table in ("sales_requests", "web_articles", "web_products", "web_categories"):
        op.drop_table(table)
