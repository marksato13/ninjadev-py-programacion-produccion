from datetime import date, datetime
from typing import Any

from sqlalchemy import CheckConstraint, DateTime, UniqueConstraint
from sqlalchemy.dialects.postgresql import JSONB
from sqlalchemy.orm import Mapped, mapped_column

from app.db import Base


class InboundMail(Base):
    """Correo recibido. No pasa por el registro de cambios: su texto no debe quedar en una tabla que no se puede borrar."""

    __tablename__ = "inbound_mails"
    __table_args__ = (CheckConstraint("read_with IN ('tabla', 'ia', 'nada')", name="read_with"),)
    id: Mapped[int] = mapped_column(primary_key=True)
    message_id: Mapped[str] = mapped_column(unique=True)
    received_at: Mapped[datetime] = mapped_column(DateTime(timezone=True))
    sender: Mapped[str]
    subject: Mapped[str]
    body: Mapped[str]
    problems: Mapped[Any] = mapped_column(JSONB)
    read_with: Mapped[str]
    draft: Mapped[Any | None] = mapped_column(JSONB(none_as_null=True))
    discarded: Mapped[bool] = mapped_column(server_default="false")
    order_number: Mapped[str | None]
    """Pedido que salió de él. Si ese pedido se deshace, el correo vuelve a estar pendiente."""


class OutboundMail(Base):
    """Correo preparado. En modo de prueba no sale de aquí."""

    __tablename__ = "outbound_mails"
    __table_args__ = (CheckConstraint("kind IN ('hoja', 'riesgos', 'semana')", name="kind"), UniqueConstraint("kind", "day", name="uq_outbound_mails_kind_day"))
    id: Mapped[int] = mapped_column(primary_key=True)
    kind: Mapped[str]
    day: Mapped[date]
    """El día de la hoja, el del aviso o el lunes de la semana resumida."""
    prepared_at: Mapped[datetime] = mapped_column(DateTime(timezone=True))
    subject: Mapped[str]
    body: Mapped[str]


class MailSender(Base):
    """De quién se aceptan correos: una dirección (`ana@empresa.pe`) o un dominio entero (`@empresa.pe`)."""

    __tablename__ = "mail_senders"
    id: Mapped[int] = mapped_column(primary_key=True)
    address: Mapped[str] = mapped_column(unique=True)


class MailboxCheck(Base):
    """Cómo fue la última consulta al buzón. Una sola fila, y ninguna si no hay buzón conectado."""

    __tablename__ = "mailbox_checks"
    __table_args__ = (CheckConstraint("id = 1", name="single"),)
    id: Mapped[int] = mapped_column(primary_key=True)
    checked_at: Mapped[datetime] = mapped_column(DateTime(timezone=True))
    read_at: Mapped[datetime | None] = mapped_column(DateTime(timezone=True))
    """La última vez que se pudo leer."""
    problem: Mapped[str]
