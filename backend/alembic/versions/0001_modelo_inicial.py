"""modelo inicial"""

import sqlalchemy as sa
from alembic import op
from sqlalchemy.dialects import postgresql

revision = '0001'
down_revision = None
branch_labels = None
depends_on = None

AUDITED = (
    "area_staffing", "work_schedules", "work_periods", "holidays", "settings", "customer_orders", "order_lines",
    "activity_types", "activities", "blocks", "baseline_blocks", "reschedules", "attendance", "overtime", "waits",
    "progress", "deliveries",
)

FUNCTIONS = """
-- RNF-03: cada fila cambiada queda anotada, venga de la aplicación o de fuera.
CREATE FUNCTION log_row() RETURNS trigger LANGUAGE plpgsql AS $$
BEGIN
  INSERT INTO change_rows (change_id, table_name, row_id, op, old, new) VALUES (
    nullif(current_setting('app.change_id', true), '')::int, TG_TABLE_NAME,
    CASE WHEN TG_OP = 'DELETE' THEN OLD.id ELSE NEW.id END, TG_OP,
    CASE WHEN TG_OP <> 'INSERT' THEN to_jsonb(OLD) END, CASE WHEN TG_OP <> 'DELETE' THEN to_jsonb(NEW) END);
  RETURN NULL;
END $$;

-- El registro solo crece.
CREATE FUNCTION forbid_change() RETURNS trigger LANGUAGE plpgsql AS $$
BEGIN
  RAISE EXCEPTION 'El registro de cambios no se modifica' USING ERRCODE = 'restrict_violation';
END $$;

-- RF-14: no se entrega más de lo pedido.
CREATE FUNCTION check_delivered() RETURNS trigger LANGUAGE plpgsql AS $$
DECLARE target int := CASE WHEN TG_TABLE_NAME = 'deliveries' THEN (to_jsonb(NEW)->>'line_id')::int ELSE NEW.id END;
BEGIN
  IF (SELECT sum(d.quantity) > l.quantity FROM deliveries d JOIN order_lines l ON l.id = d.line_id
      WHERE l.id = target GROUP BY l.quantity) THEN
    RAISE EXCEPTION 'Se entregaría más de lo pedido' USING ERRCODE = 'check_violation', CONSTRAINT = 'delivered_quantity';
  END IF;
  RETURN NULL;
END $$;

-- RN-01, RN-02 y RN-13: repartir o reprogramar no crea ni pierde trabajo.
CREATE FUNCTION check_work(target int) RETURNS void LANGUAGE plpgsql AS $$
DECLARE expected numeric; planned bigint;
BEGIN
  SELECT round(a.minutes * CASE a.kind WHEN 'por_unidad' THEN coalesce(a.units, l.quantity) ELSE 1 END)
    INTO expected FROM activities a JOIN order_lines l ON l.id = a.line_id WHERE a.id = target;
  IF expected IS NULL THEN RETURN; END IF;
  SELECT coalesce(sum(minutes), 0) INTO planned FROM blocks WHERE activity_id = target;
  IF planned <> expected THEN
    RAISE EXCEPTION 'La actividad % tiene % minutos programados de %', target, planned, expected
      USING ERRCODE = 'check_violation', CONSTRAINT = 'work_is_kept';
  END IF;
END $$;

CREATE FUNCTION check_block_work() RETURNS trigger LANGUAGE plpgsql AS $$
BEGIN
  IF TG_OP <> 'INSERT' THEN PERFORM check_work(OLD.activity_id); END IF;
  IF TG_OP <> 'DELETE' THEN PERFORM check_work(NEW.activity_id); END IF;
  RETURN NULL;
END $$;

CREATE FUNCTION check_activity_work() RETURNS trigger LANGUAGE plpgsql AS $$
BEGIN
  PERFORM check_work(NEW.id);
  RETURN NULL;
END $$;

CREATE FUNCTION check_line_work() RETURNS trigger LANGUAGE plpgsql AS $$
BEGIN
  PERFORM check_work(id) FROM activities WHERE line_id = NEW.id;
  RETURN NULL;
END $$;

CREATE TRIGGER keep BEFORE UPDATE OR DELETE ON change_rows FOR EACH ROW EXECUTE FUNCTION forbid_change();
CREATE TRIGGER keep BEFORE UPDATE OR DELETE ON changes FOR EACH ROW EXECUTE FUNCTION forbid_change();
CREATE TRIGGER delivered AFTER INSERT OR UPDATE ON deliveries FOR EACH ROW EXECUTE FUNCTION check_delivered();
CREATE TRIGGER delivered AFTER UPDATE OF quantity ON order_lines FOR EACH ROW EXECUTE FUNCTION check_delivered();
CREATE CONSTRAINT TRIGGER work AFTER INSERT OR UPDATE OR DELETE ON blocks
  DEFERRABLE INITIALLY DEFERRED FOR EACH ROW EXECUTE FUNCTION check_block_work();
CREATE CONSTRAINT TRIGGER work AFTER INSERT OR UPDATE ON activities
  DEFERRABLE INITIALLY DEFERRED FOR EACH ROW EXECUTE FUNCTION check_activity_work();
CREATE CONSTRAINT TRIGGER work AFTER UPDATE ON order_lines
  DEFERRABLE INITIALLY DEFERRED FOR EACH ROW EXECUTE FUNCTION check_line_work();
"""


def upgrade() -> None:
    op.create_table('areas',
    sa.Column('id', sa.Integer(), nullable=False),
    sa.Column('code', sa.String(), nullable=False),
    sa.Column('name', sa.String(), nullable=False),
    sa.Column('position', sa.Integer(), nullable=False),
    sa.PrimaryKeyConstraint('id', name=op.f('pk_areas')),
    sa.UniqueConstraint('code', name=op.f('uq_areas_code')),
    sa.UniqueConstraint('name', name=op.f('uq_areas_name'))
    )
    op.create_table('customer_orders',
    sa.Column('id', sa.Integer(), nullable=False),
    sa.Column('number', sa.String(), nullable=False),
    sa.Column('quote', sa.String(), server_default='', nullable=False),
    sa.Column('customer', sa.String(), server_default='', nullable=False),
    sa.Column('priority', sa.String(), server_default='normal', nullable=False),
    sa.Column('commercial_date', sa.Date(), nullable=False),
    sa.Column('planned_date', sa.Date(), nullable=False),
    sa.CheckConstraint("btrim(number) <> ''", name=op.f('ck_customer_orders_number')),
    sa.CheckConstraint("priority IN ('normal', 'alta')", name=op.f('ck_customer_orders_priority')),
    sa.PrimaryKeyConstraint('id', name=op.f('pk_customer_orders')),
    sa.UniqueConstraint('number', name=op.f('uq_customer_orders_number'))
    )
    op.create_table('holidays',
    sa.Column('id', sa.Integer(), nullable=False),
    sa.Column('day', sa.Date(), nullable=False),
    sa.Column('name', sa.String(), nullable=False),
    sa.PrimaryKeyConstraint('id', name=op.f('pk_holidays')),
    sa.UniqueConstraint('day', name=op.f('uq_holidays_day'))
    )
    op.create_table('product_families',
    sa.Column('id', sa.Integer(), nullable=False),
    sa.Column('code', sa.String(), nullable=False),
    sa.Column('name', sa.String(), nullable=False),
    sa.Column('position', sa.Integer(), nullable=False),
    sa.PrimaryKeyConstraint('id', name=op.f('pk_product_families')),
    sa.UniqueConstraint('code', name=op.f('uq_product_families_code')),
    sa.UniqueConstraint('name', name=op.f('uq_product_families_name'))
    )
    op.create_table('settings',
    sa.Column('id', sa.Integer(), nullable=False),
    sa.Column('key', sa.String(), nullable=False),
    sa.Column('value', postgresql.JSONB(astext_type=sa.Text()), nullable=False),
    sa.Column('question', sa.Integer(), nullable=True),
    sa.Column('description', sa.String(), nullable=False),
    sa.PrimaryKeyConstraint('id', name=op.f('pk_settings')),
    sa.UniqueConstraint('key', name=op.f('uq_settings_key'))
    )
    op.create_table('users',
    sa.Column('id', sa.Integer(), nullable=False),
    sa.Column('username', sa.String(), nullable=False),
    sa.Column('name', sa.String(), nullable=False),
    sa.Column('role', sa.String(), nullable=False),
    sa.Column('password_hash', sa.String(), nullable=False),
    sa.Column('active', sa.Boolean(), server_default=sa.text('true'), nullable=False),
    sa.CheckConstraint("role IN ('supervision', 'planificacion')", name=op.f('ck_users_role')),
    sa.CheckConstraint("username = lower(username) AND username <> ''", name=op.f('ck_users_username')),
    sa.PrimaryKeyConstraint('id', name=op.f('pk_users')),
    sa.UniqueConstraint('username', name=op.f('uq_users_username'))
    )
    op.create_table('wait_reasons',
    sa.Column('id', sa.Integer(), nullable=False),
    sa.Column('name', sa.String(), nullable=False),
    sa.Column('position', sa.Integer(), nullable=False),
    sa.Column('needs_detail', sa.Boolean(), server_default=sa.text('false'), nullable=False),
    sa.PrimaryKeyConstraint('id', name=op.f('pk_wait_reasons')),
    sa.UniqueConstraint('name', name=op.f('uq_wait_reasons_name'))
    )
    op.create_table('work_schedules',
    sa.Column('id', sa.Integer(), nullable=False),
    sa.Column('valid_from', sa.Date(), nullable=False),
    sa.PrimaryKeyConstraint('id', name=op.f('pk_work_schedules')),
    sa.UniqueConstraint('valid_from', name=op.f('uq_work_schedules_valid_from'))
    )
    op.create_table('activity_types',
    sa.Column('id', sa.Integer(), nullable=False),
    sa.Column('code', sa.String(), nullable=True),
    sa.Column('area_id', sa.Integer(), nullable=False),
    sa.Column('name', sa.String(), nullable=False),
    sa.CheckConstraint("btrim(name) <> ''", name=op.f('ck_activity_types_name')),
    sa.ForeignKeyConstraint(['area_id'], ['areas.id'], name=op.f('fk_activity_types_area_id')),
    sa.PrimaryKeyConstraint('id', name=op.f('pk_activity_types')),
    sa.UniqueConstraint('area_id', 'name', name=op.f('uq_activity_types_area_id_name')),
    sa.UniqueConstraint('code', name=op.f('uq_activity_types_code'))
    )
    op.create_table('area_staffing',
    sa.Column('id', sa.Integer(), nullable=False),
    sa.Column('area_id', sa.Integer(), nullable=False),
    sa.Column('people', sa.Integer(), nullable=False),
    sa.Column('valid_from', sa.Date(), nullable=False),
    sa.CheckConstraint('people >= 0', name=op.f('ck_area_staffing_people')),
    sa.ForeignKeyConstraint(['area_id'], ['areas.id'], name=op.f('fk_area_staffing_area_id')),
    sa.PrimaryKeyConstraint('id', name=op.f('pk_area_staffing')),
    sa.UniqueConstraint('area_id', 'valid_from', name=op.f('uq_area_staffing_area_id_valid_from'))
    )
    op.create_table('attendance',
    sa.Column('id', sa.Integer(), nullable=False),
    sa.Column('area_id', sa.Integer(), nullable=False),
    sa.Column('day', sa.Date(), nullable=False),
    sa.Column('people', sa.Integer(), nullable=False),
    sa.CheckConstraint('people >= 0', name=op.f('ck_attendance_people')),
    sa.ForeignKeyConstraint(['area_id'], ['areas.id'], name=op.f('fk_attendance_area_id')),
    sa.PrimaryKeyConstraint('id', name=op.f('pk_attendance')),
    sa.UniqueConstraint('area_id', 'day', name=op.f('uq_attendance_area_id_day'))
    )
    op.create_table('changes',
    sa.Column('id', sa.Integer(), nullable=False),
    sa.Column('at', sa.DateTime(timezone=True), server_default=sa.text('clock_timestamp()'), nullable=False),
    sa.Column('user_id', sa.Integer(), nullable=True),
    sa.Column('who', sa.String(), nullable=False),
    sa.Column('kind', sa.String(), nullable=False),
    sa.Column('summary', sa.String(), nullable=False),
    sa.Column('reason', sa.String(), server_default='', nullable=False),
    sa.Column('undoes', sa.Integer(), nullable=True),
    sa.ForeignKeyConstraint(['undoes'], ['changes.id'], name=op.f('fk_changes_undoes')),
    sa.ForeignKeyConstraint(['user_id'], ['users.id'], name=op.f('fk_changes_user_id')),
    sa.PrimaryKeyConstraint('id', name=op.f('pk_changes')),
    sa.UniqueConstraint('undoes', name=op.f('uq_changes_undoes'))
    )
    op.create_table('family_steps',
    sa.Column('id', sa.Integer(), nullable=False),
    sa.Column('family_id', sa.Integer(), nullable=False),
    sa.Column('area_id', sa.Integer(), nullable=False),
    sa.Column('position', sa.Integer(), nullable=False),
    sa.ForeignKeyConstraint(['area_id'], ['areas.id'], name=op.f('fk_family_steps_area_id')),
    sa.ForeignKeyConstraint(['family_id'], ['product_families.id'], name=op.f('fk_family_steps_family_id'), ondelete='CASCADE'),
    sa.PrimaryKeyConstraint('id', name=op.f('pk_family_steps')),
    sa.UniqueConstraint('family_id', 'area_id', name=op.f('uq_family_steps_family_id_area_id')),
    sa.UniqueConstraint('family_id', 'position', name=op.f('uq_family_steps_family_id_position'))
    )
    op.create_table('order_lines',
    sa.Column('id', sa.Integer(), nullable=False),
    sa.Column('order_id', sa.Integer(), nullable=False),
    sa.Column('code', sa.String(), nullable=False),
    sa.Column('product', sa.String(), nullable=False),
    sa.Column('quantity', sa.Integer(), nullable=False),
    sa.Column('family_id', sa.Integer(), nullable=False),
    sa.Column('status', sa.String(), server_default='pendiente', nullable=False),
    sa.Column('commercial_date', sa.Date(), nullable=True),
    sa.Column('planned_date', sa.Date(), nullable=True),
    sa.CheckConstraint("btrim(code) <> ''", name=op.f('ck_order_lines_code')),
    sa.CheckConstraint("btrim(product) <> ''", name=op.f('ck_order_lines_product')),
    sa.CheckConstraint("status IN ('pendiente', 'en_proceso', 'culminado', 'entregado')", name=op.f('ck_order_lines_status')),
    sa.CheckConstraint('quantity > 0', name=op.f('ck_order_lines_quantity')),
    sa.ForeignKeyConstraint(['family_id'], ['product_families.id'], name=op.f('fk_order_lines_family_id')),
    sa.ForeignKeyConstraint(['order_id'], ['customer_orders.id'], name=op.f('fk_order_lines_order_id')),
    sa.PrimaryKeyConstraint('id', name=op.f('pk_order_lines')),
    sa.UniqueConstraint('code', name=op.f('uq_order_lines_code'))
    )
    op.create_index(op.f('ix_order_lines_order_id'), 'order_lines', ['order_id'], unique=False)
    op.create_table('overtime',
    sa.Column('id', sa.Integer(), nullable=False),
    sa.Column('area_id', sa.Integer(), nullable=False),
    sa.Column('day', sa.Date(), nullable=False),
    sa.Column('minutes', sa.Integer(), nullable=False),
    sa.CheckConstraint('minutes >= 0', name=op.f('ck_overtime_minutes')),
    sa.ForeignKeyConstraint(['area_id'], ['areas.id'], name=op.f('fk_overtime_area_id')),
    sa.PrimaryKeyConstraint('id', name=op.f('pk_overtime')),
    sa.UniqueConstraint('area_id', 'day', name=op.f('uq_overtime_area_id_day'))
    )
    op.create_table('sessions',
    sa.Column('id', sa.Integer(), nullable=False),
    sa.Column('token_hash', sa.String(), nullable=False),
    sa.Column('user_id', sa.Integer(), nullable=False),
    sa.Column('expires_at', sa.DateTime(timezone=True), nullable=False),
    sa.ForeignKeyConstraint(['user_id'], ['users.id'], name=op.f('fk_sessions_user_id'), ondelete='CASCADE'),
    sa.PrimaryKeyConstraint('id', name=op.f('pk_sessions')),
    sa.UniqueConstraint('token_hash', name=op.f('uq_sessions_token_hash'))
    )
    op.create_index(op.f('ix_sessions_user_id'), 'sessions', ['user_id'], unique=False)
    op.create_table('work_periods',
    sa.Column('id', sa.Integer(), nullable=False),
    sa.Column('schedule_id', sa.Integer(), nullable=False),
    sa.Column('weekday', sa.Integer(), nullable=False),
    sa.Column('starts', sa.Time(), nullable=False),
    sa.Column('ends', sa.Time(), nullable=False),
    sa.CheckConstraint('starts < ends', name=op.f('ck_work_periods_order')),
    sa.CheckConstraint('weekday BETWEEN 0 AND 6', name=op.f('ck_work_periods_weekday')),
    sa.ForeignKeyConstraint(['schedule_id'], ['work_schedules.id'], name=op.f('fk_work_periods_schedule_id'), ondelete='CASCADE'),
    sa.PrimaryKeyConstraint('id', name=op.f('pk_work_periods')),
    sa.UniqueConstraint('schedule_id', 'weekday', 'starts', name=op.f('uq_work_periods_schedule_id_weekday_starts'))
    )
    op.create_table('activities',
    sa.Column('id', sa.Integer(), nullable=False),
    sa.Column('line_id', sa.Integer(), nullable=False),
    sa.Column('type_id', sa.Integer(), nullable=False),
    sa.Column('position', sa.Integer(), nullable=False),
    sa.Column('kind', sa.String(), nullable=False),
    sa.Column('minutes', sa.Numeric(precision=14, scale=6), nullable=False),
    sa.Column('units', sa.Integer(), nullable=True),
    sa.Column('lot', sa.String(), server_default='', nullable=False),
    sa.CheckConstraint("kind IN ('por_unidad', 'por_lote')", name=op.f('ck_activities_kind')),
    sa.CheckConstraint('minutes > 0', name=op.f('ck_activities_minutes')),
    sa.CheckConstraint('units > 0', name=op.f('ck_activities_units')),
    sa.ForeignKeyConstraint(['line_id'], ['order_lines.id'], name=op.f('fk_activities_line_id')),
    sa.ForeignKeyConstraint(['type_id'], ['activity_types.id'], name=op.f('fk_activities_type_id')),
    sa.PrimaryKeyConstraint('id', name=op.f('pk_activities')),
    sa.UniqueConstraint('line_id', 'position', name=op.f('uq_activities_line_id_position'))
    )
    op.create_table('change_rows',
    sa.Column('id', sa.Integer(), nullable=False),
    sa.Column('change_id', sa.Integer(), nullable=True),
    sa.Column('table_name', sa.String(), nullable=False),
    sa.Column('row_id', sa.Integer(), nullable=False),
    sa.Column('op', sa.String(), nullable=False),
    sa.Column('old', postgresql.JSONB(astext_type=sa.Text()), nullable=True),
    sa.Column('new', postgresql.JSONB(astext_type=sa.Text()), nullable=True),
    sa.CheckConstraint("op IN ('INSERT', 'UPDATE', 'DELETE')", name=op.f('ck_change_rows_op')),
    sa.ForeignKeyConstraint(['change_id'], ['changes.id'], name=op.f('fk_change_rows_change_id')),
    sa.PrimaryKeyConstraint('id', name=op.f('pk_change_rows'))
    )
    op.create_index(op.f('ix_change_rows_change_id'), 'change_rows', ['change_id'], unique=False)
    op.create_table('deliveries',
    sa.Column('id', sa.Integer(), nullable=False),
    sa.Column('line_id', sa.Integer(), nullable=False),
    sa.Column('delivered_on', sa.Date(), nullable=False),
    sa.Column('quantity', sa.Integer(), nullable=False),
    sa.CheckConstraint('quantity > 0', name=op.f('ck_deliveries_quantity')),
    sa.ForeignKeyConstraint(['line_id'], ['order_lines.id'], name=op.f('fk_deliveries_line_id')),
    sa.PrimaryKeyConstraint('id', name=op.f('pk_deliveries'))
    )
    op.create_index(op.f('ix_deliveries_line_id'), 'deliveries', ['line_id'], unique=False)
    op.create_table('reschedules',
    sa.Column('id', sa.Integer(), nullable=False),
    sa.Column('change_id', sa.Integer(), nullable=False),
    sa.Column('line_id', sa.Integer(), nullable=False),
    sa.Column('mode', sa.String(), nullable=False),
    sa.Column('starts_on', sa.Date(), nullable=False),
    sa.Column('starts_at', sa.Integer(), nullable=False),
    sa.Column('reason', sa.String(), nullable=False),
    sa.Column('moved', sa.Integer(), nullable=False),
    sa.Column('added_overtime', sa.Integer(), nullable=False),
    sa.CheckConstraint("btrim(reason) <> ''", name=op.f('ck_reschedules_reason')),
    sa.CheckConstraint("mode IN ('primero', 'extra', 'fecha')", name=op.f('ck_reschedules_mode')),
    sa.ForeignKeyConstraint(['change_id'], ['changes.id'], name=op.f('fk_reschedules_change_id')),
    sa.ForeignKeyConstraint(['line_id'], ['order_lines.id'], name=op.f('fk_reschedules_line_id')),
    sa.PrimaryKeyConstraint('id', name=op.f('pk_reschedules')),
    sa.UniqueConstraint('change_id', name=op.f('uq_reschedules_change_id'))
    )
    op.create_table('baseline_blocks',
    sa.Column('id', sa.Integer(), nullable=False),
    sa.Column('activity_id', sa.Integer(), nullable=False),
    sa.Column('day', sa.Date(), nullable=False),
    sa.Column('minutes', sa.Integer(), nullable=False),
    sa.Column('people', sa.Integer(), nullable=False),
    sa.Column('slot_start', sa.Integer(), nullable=False),
    sa.Column('slot_end', sa.Integer(), nullable=False),
    sa.CheckConstraint('(slot_start IS NULL) = (slot_end IS NULL) AND slot_start >= 0 AND slot_start <= slot_end', name=op.f('ck_baseline_blocks_slot')),
    sa.CheckConstraint('minutes > 0', name=op.f('ck_baseline_blocks_minutes')),
    sa.ForeignKeyConstraint(['activity_id'], ['activities.id'], name=op.f('fk_baseline_blocks_activity_id')),
    sa.PrimaryKeyConstraint('id', name=op.f('pk_baseline_blocks'))
    )
    op.create_index(op.f('ix_baseline_blocks_activity_id'), 'baseline_blocks', ['activity_id'], unique=False)
    op.create_table('blocks',
    sa.Column('id', sa.Integer(), nullable=False),
    sa.Column('activity_id', sa.Integer(), nullable=False),
    sa.Column('day', sa.Date(), nullable=False),
    sa.Column('minutes', sa.Integer(), nullable=False),
    sa.Column('people', sa.Integer(), nullable=False),
    sa.Column('position', sa.Integer(), nullable=False),
    sa.Column('slot_start', sa.Integer(), nullable=True),
    sa.Column('slot_end', sa.Integer(), nullable=True),
    sa.CheckConstraint('(slot_start IS NULL) = (slot_end IS NULL) AND slot_start >= 0 AND slot_start <= slot_end', name=op.f('ck_blocks_slot')),
    sa.CheckConstraint('minutes > 0', name=op.f('ck_blocks_minutes')),
    sa.CheckConstraint('people >= 0', name=op.f('ck_blocks_people')),
    sa.ForeignKeyConstraint(['activity_id'], ['activities.id'], name=op.f('fk_blocks_activity_id')),
    sa.PrimaryKeyConstraint('id', name=op.f('pk_blocks'))
    )
    op.create_index(op.f('ix_blocks_activity_id'), 'blocks', ['activity_id'], unique=False)
    op.create_index(op.f('ix_blocks_day'), 'blocks', ['day'], unique=False)
    op.create_table('progress',
    sa.Column('id', sa.Integer(), nullable=False),
    sa.Column('block_id', sa.Integer(), nullable=False),
    sa.Column('pct', sa.Integer(), nullable=False),
    sa.Column('actual_minutes', sa.Numeric(precision=8, scale=2), nullable=True),
    sa.CheckConstraint('actual_minutes >= 0', name=op.f('ck_progress_actual_minutes')),
    sa.CheckConstraint('pct BETWEEN 0 AND 100', name=op.f('ck_progress_pct')),
    sa.ForeignKeyConstraint(['block_id'], ['blocks.id'], name=op.f('fk_progress_block_id')),
    sa.PrimaryKeyConstraint('id', name=op.f('pk_progress')),
    sa.UniqueConstraint('block_id', name=op.f('uq_progress_block_id'))
    )
    op.create_table('waits',
    sa.Column('id', sa.Integer(), nullable=False),
    sa.Column('block_id', sa.Integer(), nullable=False),
    sa.Column('reason_id', sa.Integer(), nullable=False),
    sa.Column('detail', sa.String(), server_default='', nullable=False),
    sa.Column('opened_at', sa.DateTime(timezone=True), nullable=False),
    sa.Column('expected_on', sa.Date(), nullable=False),
    sa.Column('closed_at', sa.DateTime(timezone=True), nullable=True),
    sa.Column('lost_minutes', sa.Integer(), nullable=True),
    sa.CheckConstraint('(closed_at IS NULL) = (lost_minutes IS NULL) AND lost_minutes >= 0', name=op.f('ck_waits_lost')),
    sa.CheckConstraint('closed_at >= opened_at', name=op.f('ck_waits_closed')),
    sa.ForeignKeyConstraint(['block_id'], ['blocks.id'], name=op.f('fk_waits_block_id')),
    sa.ForeignKeyConstraint(['reason_id'], ['wait_reasons.id'], name=op.f('fk_waits_reason_id')),
    sa.PrimaryKeyConstraint('id', name=op.f('pk_waits'))
    )
    op.create_index(op.f('ix_waits_block_id'), 'waits', ['block_id'], unique=False)
    op.create_index('uq_waits_open', 'waits', ['block_id'], unique=True, postgresql_where=sa.text('closed_at IS NULL'))
    op.execute(FUNCTIONS)
    for table in AUDITED:
        op.execute(f"CREATE TRIGGER log AFTER INSERT OR UPDATE OR DELETE ON {table} FOR EACH ROW EXECUTE FUNCTION log_row()")


def downgrade() -> None:
    op.drop_index('uq_waits_open', table_name='waits', postgresql_where=sa.text('closed_at IS NULL'))
    op.drop_index(op.f('ix_waits_block_id'), table_name='waits')
    op.drop_table('waits')
    op.drop_table('progress')
    op.drop_index(op.f('ix_blocks_day'), table_name='blocks')
    op.drop_index(op.f('ix_blocks_activity_id'), table_name='blocks')
    op.drop_table('blocks')
    op.drop_index(op.f('ix_baseline_blocks_activity_id'), table_name='baseline_blocks')
    op.drop_table('baseline_blocks')
    op.drop_table('reschedules')
    op.drop_index(op.f('ix_deliveries_line_id'), table_name='deliveries')
    op.drop_table('deliveries')
    op.drop_index(op.f('ix_change_rows_change_id'), table_name='change_rows')
    op.drop_table('change_rows')
    op.drop_table('activities')
    op.drop_table('work_periods')
    op.drop_index(op.f('ix_sessions_user_id'), table_name='sessions')
    op.drop_table('sessions')
    op.drop_table('overtime')
    op.drop_index(op.f('ix_order_lines_order_id'), table_name='order_lines')
    op.drop_table('order_lines')
    op.drop_table('family_steps')
    op.drop_table('changes')
    op.drop_table('attendance')
    op.drop_table('area_staffing')
    op.drop_table('activity_types')
    op.drop_table('work_schedules')
    op.drop_table('wait_reasons')
    op.drop_table('users')
    op.drop_table('settings')
    op.drop_table('product_families')
    op.drop_table('holidays')
    op.drop_table('customer_orders')
    op.drop_table('areas')
    op.execute(
        "DROP FUNCTION log_row, forbid_change, check_delivered, check_block_work, check_activity_work, check_line_work, check_work"
    )
