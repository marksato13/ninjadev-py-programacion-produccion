import hashlib
import hmac
import re
import secrets
import threading
from dataclasses import dataclass
from datetime import UTC, datetime, timedelta

from sqlalchemy import delete, func, select
from sqlalchemy.orm import Session

from app.errors import RuleError, not_found

from .models import Role, RolePermission, User, UserSession
from .permisos import PERMISSIONS

SESSION_HOURS = 8
MIN_PASSWORD = 12


@dataclass(frozen=True)
class Account:
    id: int
    username: str
    name: str
    role: str
    role_name: str = ""
    permissions: frozenset[str] = frozenset()

    def can(self, *permissions: str) -> bool:
        """Si tiene alguno de esos permisos."""
        return not self.permissions.isdisjoint(permissions)


def hash_password(password: str, salt: str | None = None) -> str:
    salt = salt or secrets.token_hex(16)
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
    return Account(user.id, user.username, user.name, user.role, _role(db, user.role).name, frozenset(granted) & PERMISSIONS.keys())


def sign_in(db: Session, username: str, password: str, address: str) -> tuple[str, Account]:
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
    limiter.clear(key)
    db.execute(delete(UserSession).where(UserSession.expires_at <= now))
    token = secrets.token_urlsafe(32)
    db.add(UserSession(token_hash=_digest(token), user_id=user.id, expires_at=now + timedelta(hours=SESSION_HOURS)))
    return token, _account(db, user)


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
    db.execute(delete(UserSession).where(UserSession.user_id == user.id))


def deactivate(db: Session, username: str) -> bool:
    user = db.scalar(select(User).where(User.username == username.strip().lower()))
    if user is None:
        return False
    user.active = False
    db.execute(delete(UserSession).where(UserSession.user_id == user.id))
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


def roles(db: Session) -> list[RoleInfo]:
    granted: dict[int, set[str]] = {}
    for role_id, permission in db.execute(select(RolePermission.role_id, RolePermission.permission)):
        granted.setdefault(role_id, set()).add(permission)
    found = db.scalars(select(Role).order_by(Role.position))
    return [RoleInfo(r.code, r.name, tuple(p for p in PERMISSIONS if p in granted.get(r.id, ()))) for r in found]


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
        db.execute(delete(UserSession).where(UserSession.user_id == user.id))
    user.name, user.role, user.active = name, role, active
    return user.username


def change_password(db: Session, account: Account, token: str, current: str, new: str) -> None:
    """La propia. Se cierran las demás sesiones de la cuenta y sigue la que la cambió."""
    now, key = datetime.now(UTC), f"clave|{account.id}"
    if seconds := limiter.waiting(key, now):
        raise RuleError(429, f"Demasiados intentos. Espera {seconds} segundos y vuelve a probar.")
    user = db.get_one(User, account.id)
    if not hmac.compare_digest(hash_password(current, user.password_hash.split(":")[0]), user.password_hash):
        limiter.fail(key, now)
        raise RuleError(422, "La contraseña actual no es esa.")
    _strong(new)
    limiter.clear(key)
    user.password_hash = hash_password(new)
    db.execute(delete(UserSession).where(UserSession.user_id == user.id, UserSession.token_hash != _digest(token)))


def count_users(db: Session) -> int:
    return db.scalar(select(func.count()).select_from(User).where(User.active)) or 0
