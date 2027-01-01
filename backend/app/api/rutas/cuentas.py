"""Sesión, cuentas y permisos de cada cargo."""

from fastapi import APIRouter, Request, Response

from app.modules.cuentas import service as cuentas
from app.modules.cuentas.permisos import PERMISSIONS
from app.modules.nucleo import service as nucleo
from app.modules.tablero import schemas as out

from .. import schemas as body
from ..comun import Id, done
from ..deps import Administrator, Db, Token, User, Writer, address

router = APIRouter()


def user_out(account: cuentas.Account) -> body.UserOut:
    return body.UserOut(
        user=account.username, name=account.name, role=account.role, role_name=account.role_name,
        permissions=[p for p in PERMISSIONS if account.can(p)], setup_pending=account.setup_pending,
    )


@router.post("/session", tags=["sesión"])
def sign_in(data: body.SignIn, request: Request, db: Db) -> body.SessionOut:
    token, account = cuentas.sign_in(db, data.user, data.password, address(request), data.code)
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
    return [out.AccountOut(id=u.id, user=u.username, name=u.name, role=u.role, active=u.active, second_factor=u.totp_on) for u in cuentas.users(db)]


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


@router.get("/session/second-factor", tags=["cuentas"])
def second_factor(db: Db, user: User) -> body.SecondFactorOut:
    on, left = cuentas.second_factor(db, user)
    return body.SecondFactorOut(on=on, codes_left=left)


@router.post("/session/second-factor", tags=["cuentas"])
def start_second_factor(data: body.ConfirmPasswordIn, db: Writer, user: User) -> body.SecondFactorStartOut:
    secret, uri = cuentas.start_second_factor(db, user, data.current)
    return body.SecondFactorStartOut(secret=secret, uri=uri)


@router.put("/session/second-factor", tags=["cuentas"])
def confirm_second_factor(data: body.CodeIn, db: Writer, user: User, token: Token) -> body.RecoveryCodesOut:
    codes = cuentas.confirm_second_factor(db, user, token, data.code)
    nucleo.record(db, user, "cuenta", f"{user.name} activó la verificación en dos pasos.", area="cuentas")
    return body.RecoveryCodesOut(codes=codes)


@router.post("/session/second-factor/off", tags=["cuentas"])
def drop_second_factor(data: body.ConfirmPasswordIn, db: Writer, user: User) -> out.ChangeOut:
    cuentas.drop_second_factor(db, user, data.current)
    return done(db, user, nucleo.record(db, user, "cuenta", f"{user.name} quitó la verificación en dos pasos.", area="cuentas"))


@router.post("/session/recovery", status_code=204, tags=["sesión"])
def use_password_link(data: body.NewPasswordIn, db: Db) -> Response:
    """Con un enlace de un solo uso. No abre sesión: se entra después, con la contraseña nueva."""
    account = cuentas.use_password_link(db, data.token, data.new)
    nucleo.lock(db)
    nucleo.record(db, account, "cuenta", f"{account.name} puso una contraseña nueva con un enlace.", area="cuentas")
    return Response(status_code=204)


@router.post("/users/{account}/password-link", status_code=201, tags=["cuentas"])
def password_link(account: Id, db: Writer, user: Administrator) -> body.PasswordLinkOut:
    name, token = cuentas.password_link(db, user, account)
    nucleo.record(db, user, "cuenta", f"Cuenta «{name}»: enlace para poner una contraseña nueva.", area="cuentas")
    return body.PasswordLinkOut(token=token, minutes=cuentas.LINK_MINUTES)


@router.delete("/users/{account}/second-factor", tags=["cuentas"])
def drop_second_factor_of(account: Id, db: Writer, user: Administrator) -> out.ChangeOut:
    name = cuentas.drop_second_factor_of(db, user, account)
    return done(db, user, nucleo.record(db, user, "cuenta", f"Cuenta «{name}»: verificación en dos pasos quitada.", area="cuentas"))


@router.get("/roles", tags=["cuentas"])
def roles(db: Db, user: Administrator) -> out.RolesOut:
    return out.RolesOut(
        roles=[out.RoleOut(code=r.code, name=r.name, permissions=list(r.permissions), second_factor=r.second_factor) for r in cuentas.roles(db)],
        permissions=[out.PermissionOut(code=code, area=area, label=label) for code, (area, label) in PERMISSIONS.items()],
    )


@router.put("/roles/{role}/permissions", tags=["cuentas"])
def set_permissions(role: str, data: body.PermissionsIn, db: Writer, user: Administrator) -> out.ChangeOut:
    # El cambio se abre antes: así cada permiso que se da o se quita queda anotado con él.
    change = nucleo.record(db, user, "permisos", f"{cuentas.role_name(db, role)}: permisos cambiados.", area="cuentas")
    cuentas.set_permissions(db, user, role, data.permissions)
    if data.second_factor is not None and cuentas.ask_second_factor(db, user, role, data.second_factor):
        asks = "pide" if data.second_factor else "ya no pide"
        change = nucleo.record(db, user, "permisos", f"{cuentas.role_name(db, role)}: {asks} la verificación en dos pasos.", area="cuentas")
    return done(db, user, change)
