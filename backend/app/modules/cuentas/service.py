import base64
import hashlib
import hmac
import re
import secrets
import threading
from dataclasses import dataclass
from datetime import UTC, datetime, timedelta

from sqlalchemy import delete, func, select, update
from sqlalchemy.orm import Session

from app.errors import RuleError, not_found

from . import totp
from .models import PasswordLink, RecoveryCode, Role, RolePermission, User, UserSession
from .permisos import PERMISSIONS

SESSION_HOURS = 8
MIN_PASSWORD = 12
LINK_MINUTES = 60
RECOVERY_CODES = 10
ISSUER = "Sendalba"


@dataclass(frozen=True)
class Account:
    id: int
    username: str
    name: str
    role: str
    role_name: str = ""
    permissions: frozenset[str] = frozenset()
    setup_pending: bool = False
    """Su cargo pide los dos pasos y aún no los activó: solo puede hacer eso."""

    def can(self, *permissions: str) -> bool:
        """Si tiene alguno de esos permisos."""
        return not self.permissions.isdisjoint(permissions)


_HASHING = threading.BoundedSemaphore(4)
"""Cada cálculo ocupa 16 MB. Muchas entradas a la vez esperan su turno en lugar de agotar la memoria."""


def hash_password(password: str, salt: str | None = None) -> str:
    salt = salt or secrets.token_hex(16)
    with _HASHING:
        return f"{salt}:{hashlib.scrypt(password.encode(), salt=salt.encode(), n=16384, r=8, p=1, dklen=32).hex()}"


_DUMMY = hash_password(secrets.token_hex(16))


class Limiter:
    """Tras cinco fallos seguidos, medio minuto de espera. Vive en memoria: hay un solo proceso de la API."""

    def __init__(self, limit: int = 5, wait: int = 30, size: int = 1000) -> None:
        self.limit, self.wait, self.size = limit, wait, size
        self._failures: dict[str, tuple[int, datetime | None]] = {}
        self._lock = threading.Lock()

    def waiting(self, key: str, now: datetime) -> int:
        until = self._failures.get(key, (0, None))[1]
        return max(0, int((until - now).total_seconds() + 0.999)) if until else 0

    def fail(self, key: str, now: datetime) -> None:
        with self._lock:
            times, until = self._failures.pop(key, (0, None))
            times = 1 if until and until <= now else times + 1
            if len(self._failures) >= self.size:
                self._failures.pop(next(iter(self._failures)))
            self._failures[key] = (times, now + timedelta(seconds=self.wait) if times >= self.limit else None)

    def clear(self, key: str) -> None:
        with self._lock:
            self._failures.pop(key, None)


limiter = Limiter()


def _digest(token: str) -> str:
    return hashlib.sha256(token.encode()).hexdigest()


def _account(db: Session, user: User) -> Account:
    granted = db.scalars(select(RolePermission.permission).join(Role, Role.id == RolePermission.role_id).where(Role.code == user.role))
    role = _role(db, user.role)
    return Account(user.id, user.username, user.name, user.role, role.name, frozenset(granted) & PERMISSIONS.keys(), role.second_factor and not user.totp_on)


def sign_in(db: Session, username: str, password: str, address: str, code: str = "") -> tuple[str, Account]:
    now = datetime.now(UTC)
    username = username.strip().lower()
    key = f"{username}|{address}"
    if seconds := limiter.waiting(key, now):
        raise RuleError(429, f"Demasiados intentos. Espera {seconds} segundos y vuelve a probar.")
    user = db.scalar(select(User).where(User.username == username, User.active))
    # Se calcula siempre, exista o no la cuenta, para que el tiempo no delate qué usuarios existen.
    expected = user.password_hash if user else _DUMMY
    matches = hmac.compare_digest(hash_password(password, expected.split(":")[0]), expected)
    if not user or not matches:
        limiter.fail(key, now)
        raise RuleError(401, "El usuario o la contraseña no coinciden.")
    if user.totp_on:
        _second_factor(db, user, code, now)
    limiter.clear(key)
    db.execute(delete(UserSession).where(UserSession.expires_at <= now))
    token = secrets.token_urlsafe(32)
    db.add(UserSession(token_hash=_digest(token), user_id=user.id, expires_at=now + timedelta(hours=SESSION_HOURS)))
    return token, _account(db, user)


def _second_factor(db: Session, user: User, code: str, now: datetime) -> None:
    """Con la contraseña ya comprobada. El freno es por cuenta: cambiar de dirección no da más intentos."""
    key = f"codigo|{user.id}"
    if seconds := limiter.waiting(key, now):
        raise RuleError(429, f"Demasiados intentos. Espera {seconds} segundos y vuelve a probar.")
    code = re.sub(r"[\s-]", "", code).lower()
    if not code:
        raise RuleError(428, "Escribe el código de tu app de verificación.")
    if not _use_code(db, user, code, now):
        limiter.fail(key, now)
        raise RuleError(428, "Ese código no vale o ya se usó. Espera al siguiente, o usa uno de recuperación.")
    limiter.clear(key)


def _use_code(db: Session, user: User, code: str, now: datetime) -> bool:
    """Gasta el código. Con la condición en la misma orden, dos entradas a la vez no usan el mismo."""
    step = totp.matching_step(user.totp_secret or "", code, now.timestamp(), user.totp_step)
    if step is not None:
        spent = update(User).where(User.id == user.id, User.totp_step < step).values(totp_step=step).returning(User.id)
    else:
        spent = delete(RecoveryCode).where(RecoveryCode.user_id == user.id, RecoveryCode.code_hash == _digest(code)).returning(RecoveryCode.id)
    return db.scalar(spent) is not None


def account_of(db: Session, token: str) -> Account | None:
    user = db.scalar(
        select(User).join(UserSession, UserSession.user_id == User.id)
        .where(UserSession.token_hash == _digest(token), UserSession.expires_at > datetime.now(UTC), User.active)
    )
    return _account(db, user) if user else None


def sign_out(db: Session, token: str) -> None:
    db.execute(delete(UserSession).where(UserSession.token_hash == _digest(token)))


def save_user(db: Session, username: str, name: str, role: str, password: str) -> None:
    """Crea la cuenta o la actualiza. Al cambiarla se cierran sus sesiones."""
    _role(db, role)
    username = username.strip().lower()
    user = db.scalar(select(User).where(User.username == username))
    if user is None:
        user = User(username=username)
        db.add(user)
    user.name, user.role, user.password_hash, user.active = name, role, hash_password(password), True
    db.flush()
    _close(db, user.id)


def _close(db: Session, user_id: int) -> None:
    """Cierra sus sesiones y anula el enlace que tuviera pendiente."""
    db.execute(delete(UserSession).where(UserSession.user_id == user_id))
    db.execute(delete(PasswordLink).where(PasswordLink.user_id == user_id))


def deactivate(db: Session, username: str) -> bool:
    user = db.scalar(select(User).where(User.username == username.strip().lower()))
    if user is None:
        return False
    user.active = False
    _close(db, user.id)
    return True


def users(db: Session) -> list[User]:
    return list(db.scalars(select(User).order_by(User.active.desc(), User.username)))


def role_name(db: Session, code: str) -> str:
    return _role(db, code).name


def _role(db: Session, code: str) -> Role:
    role = db.scalar(select(Role).where(Role.code == code))
    if role is None:
        raise not_found(f"el cargo «{code}»")
    return role


@dataclass(frozen=True)
class RoleInfo:
    code: str
    name: str
    permissions: tuple[str, ...]
    second_factor: bool


def roles(db: Session) -> list[RoleInfo]:
    granted: dict[int, set[str]] = {}
    for role_id, permission in db.execute(select(RolePermission.role_id, RolePermission.permission)):
        granted.setdefault(role_id, set()).add(permission)
    found = db.scalars(select(Role).order_by(Role.position))
    return [RoleInfo(r.code, r.name, tuple(p for p in PERMISSIONS if p in granted.get(r.id, ())), r.second_factor) for r in found]


def set_permissions(db: Session, actor: Account, code: str, permissions: set[str]) -> None:
    """Cambia lo que puede hacer un cargo. Vale desde la siguiente petición de cada persona."""
    role = _role(db, code)
    if unknown := permissions - PERMISSIONS.keys():
        raise RuleError(422, f"No existe el permiso «{sorted(unknown)[0]}».")
    for permission in permissions:
        area, _, action = permission.partition(".")
        if action != "ver" and f"{area}.ver" in PERMISSIONS and f"{area}.ver" not in permissions:
            raise RuleError(422, f"Para «{PERMISSIONS[permission][1]}» hace falta también «{PERMISSIONS[f'{area}.ver'][1]}».")
    if actor.role == code and "cuentas.editar" not in permissions:
        raise RuleError(409, "Tu propio cargo no puede quedarse sin administrar las cuentas.")
    db.execute(delete(RolePermission).where(RolePermission.role_id == role.id, RolePermission.permission.not_in(permissions)))
    have = set(db.scalars(select(RolePermission.permission).where(RolePermission.role_id == role.id)))
    db.add_all(RolePermission(role_id=role.id, permission=p) for p in sorted(permissions - have))
    db.flush()


def ask_second_factor(db: Session, actor: Account, code: str, asked: bool) -> bool:
    """Pide o deja de pedir los dos pasos a un cargo. Devuelve si cambió. Vale también para las sesiones ya abiertas."""
    role = _role(db, code)
    if role.second_factor == asked:
        return False
    if asked and actor.role == code and not db.get_one(User, actor.id).totp_on:
        raise RuleError(409, "Activa primero tu propia verificación en dos pasos, desde tu nombre, arriba. Después pídela a tu cargo.")
    role.second_factor = asked
    return True


def _strong(password: str) -> None:
    if len(password) < MIN_PASSWORD:
        raise RuleError(422, f"La contraseña necesita {MIN_PASSWORD} caracteres o más.")


def create_user(db: Session, username: str, name: str, role: str, password: str) -> None:
    username = username.strip().lower()
    if not re.fullmatch(r"[a-z0-9._-]{2,40}", username):
        raise RuleError(422, "El usuario lleva de 2 a 40 letras sin tilde, números, puntos o guiones, sin espacios.")
    _strong(password)
    if db.scalar(select(User.id).where(User.username == username)):
        raise RuleError(409, f"Ya hay una cuenta «{username}».")
    save_user(db, username, name, role, password)


def edit_user(db: Session, actor: Account, user_id: int, *, name: str, role: str, active: bool, password: str | None) -> str:
    """Devuelve el usuario. Si cambia el cargo, la contraseña o la baja, se cierran sus sesiones."""
    user = db.get(User, user_id)
    if user is None:
        raise not_found("esa cuenta")
    _role(db, role)
    if user.id == actor.id and (not active or role != user.role or password):
        # Así siempre queda alguien que administre las cuentas: quien está cambiando las demás.
        raise RuleError(409, "Tu propia cuenta no se da de baja ni cambia de cargo aquí. Tu contraseña se cambia desde tu nombre, arriba.")
    if password:
        _strong(password)
        user.password_hash = hash_password(password)
    if password or not active or role != user.role:
        _close(db, user.id)
    user.name, user.role, user.active = name, role, active
    return user.username


def change_password(db: Session, account: Account, token: str, current: str, new: str) -> None:
    """La propia. Se cierran las demás sesiones de la cuenta y sigue la que la cambió."""
    user = _confirmed(db, account, current)
    _strong(new)
    user.password_hash = hash_password(new)
    _close_others(db, user.id, token)


def _confirmed(db: Session, account: Account, password: str) -> User:
    """La cuenta propia, tras volver a escribir la contraseña: una pantalla abierta no basta para tocar su seguridad."""
    now, key = datetime.now(UTC), f"clave|{account.id}"
    if seconds := limiter.waiting(key, now):
        raise RuleError(429, f"Demasiados intentos. Espera {seconds} segundos y vuelve a probar.")
    user = db.get_one(User, account.id)
    if not hmac.compare_digest(hash_password(password, user.password_hash.split(":")[0]), user.password_hash):
        limiter.fail(key, now)
        raise RuleError(422, "La contraseña actual no es esa.")
    limiter.clear(key)
    return user


def _close_others(db: Session, user_id: int, token: str) -> None:
    db.execute(delete(UserSession).where(UserSession.user_id == user_id, UserSession.token_hash != _digest(token)))
    db.execute(delete(PasswordLink).where(PasswordLink.user_id == user_id))


# ---------- Segundo factor ----------

def second_factor(db: Session, account: Account) -> tuple[bool, int]:
    """Si la cuenta propia lo tiene, y cuántos códigos de recuperación le quedan."""
    left = db.scalar(select(func.count()).select_from(RecoveryCode).where(RecoveryCode.user_id == account.id)) or 0
    return db.get_one(User, account.id).totp_on, left


def start_second_factor(db: Session, account: Account, password: str) -> tuple[str, str]:
    """Clave nueva y lo que lleva el QR. No cambia nada hasta confirmar un código."""
    user = _confirmed(db, account, password)
    if user.totp_on:
        raise RuleError(409, "Ya tienes la verificación en dos pasos. Quítala antes de configurarla en otro teléfono.")
    user.totp_secret = base64.b32encode(secrets.token_bytes(20)).decode()
    return user.totp_secret, totp.uri(user.totp_secret, user.username, ISSUER)


def confirm_second_factor(db: Session, account: Account, token: str, code: str) -> list[str]:
    """La activa y devuelve los códigos de recuperación: solo se ven esta vez. Cierra las demás sesiones."""
    user, now, key = db.get_one(User, account.id), datetime.now(UTC), f"codigo|{account.id}"
    if user.totp_on or not user.totp_secret:
        raise RuleError(409, "Empieza otra vez: esta configuración ya no está pendiente.")
    if seconds := limiter.waiting(key, now):
        raise RuleError(429, f"Demasiados intentos. Espera {seconds} segundos y vuelve a probar.")
    step = totp.matching_step(user.totp_secret, re.sub(r"\s", "", code), now.timestamp(), 0)
    if step is None:
        limiter.fail(key, now)
        raise RuleError(422, "Ese código no coincide. Mira que la hora del teléfono sea automática y prueba con el siguiente.")
    limiter.clear(key)
    user.totp_on, user.totp_step = True, step
    codes = [f"{secrets.token_hex(3)}-{secrets.token_hex(3)}" for _ in range(RECOVERY_CODES)]
    db.execute(delete(RecoveryCode).where(RecoveryCode.user_id == user.id))
    db.add_all(RecoveryCode(user_id=user.id, code_hash=_digest(c.replace("-", ""))) for c in codes)
    _close_others(db, user.id, token)
    return codes


def _without_second_factor(db: Session, user: User) -> None:
    user.totp_on, user.totp_secret, user.totp_step = False, None, 0
    db.execute(delete(RecoveryCode).where(RecoveryCode.user_id == user.id))


def drop_second_factor(db: Session, account: Account, password: str) -> None:
    user = _confirmed(db, account, password)
    if _role(db, user.role).second_factor:
        raise RuleError(409, "Tu cargo pide la verificación en dos pasos. Si cambias de teléfono, pide a quien administra que te la quite y configúrala otra vez.")
    _without_second_factor(db, user)


def drop_second_factor_of(db: Session, actor: Account | None, user_id: int) -> str:
    """Para quien perdió el teléfono y los códigos. La propia se quita con la contraseña."""
    user = _other(db, actor, user_id)
    if not user.totp_on:
        raise RuleError(409, f"«{user.username}» no tiene la verificación en dos pasos.")
    _without_second_factor(db, user)
    return user.username


def user_id(db: Session, username: str) -> int:
    found = db.scalar(select(User.id).where(User.username == username.strip().lower()))
    if found is None:
        raise not_found("esa cuenta")
    return found


def _other(db: Session, actor: Account | None, user_id: int) -> User:
    user = db.get(User, user_id)
    if user is None:
        raise not_found("esa cuenta")
    if actor and user.id == actor.id:
        raise RuleError(409, "Para tu propia cuenta, usa las opciones de tu nombre, arriba.")
    return user


# ---------- Recuperar la contraseña ----------

def password_link(db: Session, actor: Account, user_id: int) -> tuple[str, str]:
    """Usuario y testigo del enlace. Quien lo crea no llega a saber la contraseña que se ponga."""
    user = _other(db, actor, user_id)
    if not user.active:
        raise RuleError(409, f"«{user.username}» está de baja. Actívala antes.")
    token = secrets.token_urlsafe(32)
    db.execute(delete(PasswordLink).where(PasswordLink.user_id == user.id))
    db.add(PasswordLink(user_id=user.id, token_hash=_digest(token), expires_at=datetime.now(UTC) + timedelta(minutes=LINK_MINUTES)))
    return user.username, token


def use_password_link(db: Session, token: str, new: str) -> Account:
    """Pone la contraseña, gasta el enlace y cierra todas las sesiones. El segundo factor, si lo hay, se sigue pidiendo."""
    _strong(new)
    # Se borra y se lee en una sola orden: dos a la vez no gastan el mismo.
    found = db.execute(
        delete(PasswordLink).where(PasswordLink.token_hash == _digest(token)).returning(PasswordLink.user_id, PasswordLink.expires_at)
    ).first()
    user = db.get(User, found.user_id) if found and found.expires_at > datetime.now(UTC) else None
    if user is None or not user.active:
        raise RuleError(410, "Este enlace ya se usó o caducó. Pide otro a quien administra el sistema.")
    user.password_hash = hash_password(new)
    _close(db, user.id)
    return _account(db, user)


def count_users(db: Session) -> int:
    return db.scalar(select(func.count()).select_from(User).where(User.active)) or 0
