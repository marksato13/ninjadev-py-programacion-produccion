"""Sesión, cuentas y permisos de cada cargo."""

from fastapi import APIRouter, Request, Response

from app.modules.cuentas import service as cuentas
from app.modules.cuentas.permisos import PERMISSIONS
from app.modules.nucleo import service as nucleo
from app.modules.tablero import schemas as out

from .. import schemas as body
from ..comun import Id, done
from ..deps import Administrator, Db, Token, User, Writer

router = APIRouter()


def user_out(account: cuentas.Account) -> body.UserOut:
    return body.UserOut(
        user=account.username, name=account.name, role=account.role, role_name=account.role_name,
        permissions=[p for p in PERMISSIONS if account.can(p)],
    )


@router.post("/session", tags=["sesión"])
def sign_in(data: body.SignIn, request: Request, db: Db) -> body.SessionOut:
    """La dirección la pone el último proxy, que es el nuestro."""
    forwarded = request.headers.get("x-forwarded-for", "").split(",")[-1].strip()
    address = forwarded or (request.client.host if request.client else "")
    token, account = cuentas.sign_in(db, data.user, data.password, address)
    return body.SessionOut(token=token, seconds=cuentas.SESSION_HOURS * 3600, user=user_out(account))


@router.get("/session", tags=["sesión"])
def who(user: User) -> body.UserOut:
    return user_out(user)


@router.delete("/session", status_code=204, tags=["sesión"])
def sign_out(db: Db, token: Token) -> Response:
    cuentas.sign_out(db, token)
    return Response(status_code=204)


# ---------- Cuentas y permisos ----------

@router.get("/users", tags=["cuentas"])
def users(db: Db, user: Administrator) -> list[out.AccountOut]:
    return [out.AccountOut(id=u.id, user=u.username, name=u.name, role=u.role, active=u.active) for u in cuentas.users(db)]


@router.post("/users", status_code=201, tags=["cuentas"])
def add_user(data: body.UserNewIn, db: Writer, user: Administrator) -> out.ChangeOut:
    cuentas.create_user(db, data.user, data.name, data.role, data.password)
    return done(db, user, nucleo.record(db, user, "cuenta", f"Cuenta «{data.user}» creada.", area="cuentas"))


@router.put("/users/{account}", tags=["cuentas"])
def edit_user(account: Id, data: body.UserEditIn, db: Writer, user: Administrator) -> out.ChangeOut:
    name = cuentas.edit_user(db, user, account, name=data.name, role=data.role, active=data.active, password=data.password or None)
    state = "guardada" if data.active else "dada de baja"
    return done(db, user, nucleo.record(db, user, "cuenta", f"Cuenta «{name}» {state}{', con contraseña nueva' if data.password else ''}.", area="cuentas"))


@router.put("/session/password", tags=["cuentas"])
def change_password(data: body.PasswordIn, db: Writer, user: User, token: Token) -> out.ChangeOut:
    cuentas.change_password(db, user, token, data.current, data.new)
    return done(db, user, nucleo.record(db, user, "cuenta", f"{user.name} cambió su contraseña.", area="cuentas"))


@router.get("/roles", tags=["cuentas"])
def roles(db: Db, user: Administrator) -> out.RolesOut:
    return out.RolesOut(
        roles=[out.RoleOut(code=r.code, name=r.name, permissions=list(r.permissions)) for r in cuentas.roles(db)],
        permissions=[out.PermissionOut(code=code, area=area, label=label) for code, (area, label) in PERMISSIONS.items()],
    )


@router.put("/roles/{role}/permissions", tags=["cuentas"])
def set_permissions(role: str, data: body.PermissionsIn, db: Writer, user: Administrator) -> out.ChangeOut:
    # El cambio se abre antes: así cada permiso que se da o se quita queda anotado con él.
    change = nucleo.record(db, user, "permisos", f"{cuentas.role_name(db, role)}: permisos cambiados.", area="cuentas")
    cuentas.set_permissions(db, user, role, data.permissions)
    return done(db, user, change)
