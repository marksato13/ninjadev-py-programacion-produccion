"""pedidos anulados: desde cuándo y por qué"""

import sqlalchemy as sa
from alembic import op

revision = "0012"
down_revision = "0011"
branch_labels = None
depends_on = None


def upgrade() -> None:
    op.add_column("customer_orders", sa.Column("cancelled_on", sa.Date(), nullable=True))
    op.add_column("customer_orders", sa.Column("cancel_reason", sa.String(), server_default="", nullable=False))
    op.create_check_constraint(op.f("ck_customer_orders_cancelled"), "customer_orders", "(cancelled_on IS NULL) = (btrim(cancel_reason) = '')")


def downgrade() -> None:
    op.drop_constraint(op.f("ck_customer_orders_cancelled"), "customer_orders", type_="check")
    op.drop_column("customer_orders", "cancel_reason")
    op.drop_column("customer_orders", "cancelled_on")
