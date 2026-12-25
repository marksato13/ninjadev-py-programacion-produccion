import hashlib
import hmac
import secrets
import threading
from dataclasses import dataclass
from datetime import UTC, datetime, timedelta
from typing import Literal

from sqlalchemy import delete, func, select
from sqlalchemy.orm import Session

from app.errors import RuleError

from .models import User, UserSession

Role = Literal["supervision", "planificacion"]
SESSION_HOURS = 8


@dataclass(frozen=True)
class Account:
    id: int
    username: str
    name: str
    role: Role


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


def _account(user: User) -> Account:
    return Account(user.id, user.username, user.name, user.role)  # type: ignore[arg-type]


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
    return token, _account(user)


def account_of(db: Session, token: str) -> Account | None:
    user = db.scalar(
        select(User).join(UserSession, UserSession.user_id == User.id)
        .where(UserSession.token_hash == _digest(token), UserSession.expires_at > datetime.now(UTC), User.active)
    )
    return _account(user) if user else None


def sign_out(db: Session, token: str) -> None:
    db.execute(delete(UserSession).where(UserSession.token_hash == _digest(token)))


def save_user(db: Session, username: str, name: str, role: Role, password: str) -> None:
    """Crea la cuenta o la actualiza. Al cambiarla se cierran sus sesiones."""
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


def count_users(db: Session) -> int:
    return db.scalar(select(func.count()).select_from(User).where(User.active)) or 0
