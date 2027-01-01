from datetime import datetime

from sqlalchemy import BigInteger, CheckConstraint, DateTime, ForeignKey, UniqueConstraint, text
from sqlalchemy.orm import Mapped, mapped_column

from app.db import Base


class Role(Base):
    """Cargo. Lo que puede hacer está en `role_permissions`."""

    __tablename__ = "roles"
    id: Mapped[int] = mapped_column(primary_key=True)
    code: Mapped[str] = mapped_column(unique=True)
    name: Mapped[str] = mapped_column(unique=True)
    position: Mapped[int]
    second_factor: Mapped[bool] = mapped_column(server_default=text("false"))
    """Quien tiene este cargo no hace nada hasta activar la verificación en dos pasos."""


class RolePermission(Base):
    __tablename__ = "role_permissions"
    __table_args__ = (UniqueConstraint("role_id", "permission"),)
    id: Mapped[int] = mapped_column(primary_key=True)
    role_id: Mapped[int] = mapped_column(ForeignKey("roles.id", ondelete="CASCADE"))
    permission: Mapped[str]
    """Uno de `permisos.PERMISSIONS`."""


class User(Base):
    __tablename__ = "users"
    __table_args__ = (
        CheckConstraint("username = lower(username) AND username <> ''", name="username"),
        CheckConstraint("NOT totp_on OR totp_secret IS NOT NULL", name="totp"),
    )
    id: Mapped[int] = mapped_column(primary_key=True)
    username: Mapped[str] = mapped_column(unique=True)
    name: Mapped[str]
    role: Mapped[str] = mapped_column(ForeignKey("roles.code"))
    password_hash: Mapped[str]
    active: Mapped[bool] = mapped_column(server_default=text("true"))
    totp_secret: Mapped[str | None]
    """Hace falta entero para calcular el código. Mientras `totp_on` sea falso, está a medio activar."""
    totp_on: Mapped[bool] = mapped_column(server_default=text("false"))
    totp_step: Mapped[int] = mapped_column(BigInteger, server_default=text("0"))
    """Último código usado, para que no valga dos veces."""


class RecoveryCode(Base):
    """Para entrar sin el teléfono. Se borra al usarlo."""

    __tablename__ = "recovery_codes"
    __table_args__ = (UniqueConstraint("user_id", "code_hash"),)
    id: Mapped[int] = mapped_column(primary_key=True)
    user_id: Mapped[int] = mapped_column(ForeignKey("users.id", ondelete="CASCADE"))
    code_hash: Mapped[str]


class PasswordLink(Base):
    """Enlace para poner una contraseña nueva. Uno por cuenta: pedir otro anula el anterior."""

    __tablename__ = "password_links"
    id: Mapped[int] = mapped_column(primary_key=True)
    user_id: Mapped[int] = mapped_column(ForeignKey("users.id", ondelete="CASCADE"), unique=True)
    token_hash: Mapped[str] = mapped_column(unique=True)
    expires_at: Mapped[datetime] = mapped_column(DateTime(timezone=True))


class UserSession(Base):
    """Del testigo solo se guarda su resumen: quien lea la base no puede entrar con él."""

    __tablename__ = "sessions"
    id: Mapped[int] = mapped_column(primary_key=True)
    token_hash: Mapped[str] = mapped_column(unique=True)
    user_id: Mapped[int] = mapped_column(ForeignKey("users.id", ondelete="CASCADE"), index=True)
    expires_at: Mapped[datetime] = mapped_column(DateTime(timezone=True))
