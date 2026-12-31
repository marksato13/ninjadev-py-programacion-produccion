"""cargos y permisos por área

Los permisos de supervisión y planificación son los que ya tenían. Los demás cargos son una propuesta:
se cambian desde Ajustes sin tocar el código.
"""

import sqlalchemy as sa
from alembic import op

revision = "0006"
down_revision = "0005"
branch_labels = None
depends_on = None

ROLES = [
    ("gerencia", "Gerencia", (
        "produccion.ver", "ventas.ver", "almacen.ver", "compras.ver", "calidad.ver", "instalaciones.ver", "mantenimiento.ver", "gerencia.ver", "cuentas.editar",
    )),
    ("administracion", "Administración", ("web.editar", "cuentas.editar")),
    ("supervision", "Supervisión", (
        "produccion.ver", "produccion.editar", "produccion.aprobar", "ventas.ver", "almacen.ver", "compras.ver", "compras.pedir",
        "calidad.ver", "instalaciones.ver", "mantenimiento.ver", "cuentas.editar",
    )),
    ("planificacion", "Planificación", ("produccion.ver", "produccion.editar", "ventas.ver", "almacen.ver", "compras.ver", "compras.pedir")),
    ("ventas", "Ventas", ("ventas.ver", "ventas.editar", "produccion.ver")),
    ("almacen", "Almacén", ("almacen.ver", "almacen.editar", "compras.ver", "compras.pedir", "produccion.ver")),
    ("compras", "Compras", ("compras.ver", "compras.pedir", "compras.editar", "almacen.ver")),
    ("calidad", "Calidad", ("calidad.ver", "calidad.editar", "produccion.ver")),
    ("instalaciones", "Despacho e instalación", ("instalaciones.ver", "instalaciones.editar", "calidad.ver", "produccion.ver")),
    ("mantenimiento", "Mantenimiento", ("mantenimiento.ver", "mantenimiento.editar", "almacen.ver", "compras.ver", "compras.pedir")),
]


def upgrade() -> None:
    op.create_table('roles',
    sa.Column('id', sa.Integer(), nullable=False),
    sa.Column('code', sa.String(), nullable=False),
    sa.Column('name', sa.String(), nullable=False),
    sa.Column('position', sa.Integer(), nullable=False),
    sa.PrimaryKeyConstraint('id', name=op.f('pk_roles')),
    sa.UniqueConstraint('code', name=op.f('uq_roles_code')),
    sa.UniqueConstraint('name', name=op.f('uq_roles_name'))
    )
    op.create_table('role_permissions',
    sa.Column('id', sa.Integer(), nullable=False),
    sa.Column('role_id', sa.Integer(), nullable=False),
    sa.Column('permission', sa.String(), nullable=False),
    sa.ForeignKeyConstraint(['role_id'], ['roles.id'], name=op.f('fk_role_permissions_role_id'), ondelete='CASCADE'),
    sa.PrimaryKeyConstraint('id', name=op.f('pk_role_permissions')),
    sa.UniqueConstraint('role_id', 'permission', name=op.f('uq_role_permissions_role_id_permission'))
    )
    op.add_column('changes', sa.Column('area', sa.String(), server_default='produccion', nullable=False))
    connection = op.get_bind()
    for position, (code, name, permissions) in enumerate(ROLES):
        role = connection.execute(
            sa.text("INSERT INTO roles (code, name, position) VALUES (:code, :name, :position) RETURNING id"), {"code": code, "name": name, "position": position},
        ).scalar_one()
        connection.execute(
            sa.text("INSERT INTO role_permissions (role_id, permission) VALUES (:role, :permission)"), [{"role": role, "permission": p} for p in permissions],
        )
    # Los permisos quedan anotados fila a fila, como lo demás (RNF-03).
    op.execute("CREATE TRIGGER log AFTER INSERT OR UPDATE OR DELETE ON role_permissions FOR EACH ROW EXECUTE FUNCTION log_row()")
    op.drop_constraint(op.f('ck_users_role'), 'users', type_='check')
    op.create_foreign_key(op.f('fk_users_role'), 'users', 'roles', ['role'], ['code'])


def downgrade() -> None:
    # Falla si quedan cuentas de otros cargos: no se borra ni se cambia ninguna a escondidas.
    op.drop_constraint(op.f('fk_users_role'), 'users', type_='foreignkey')
    op.create_check_constraint(op.f('ck_users_role'), 'users', "role IN ('supervision', 'planificacion')")
    op.drop_column('changes', 'area')
    op.drop_table('role_permissions')
    op.drop_table('roles')
