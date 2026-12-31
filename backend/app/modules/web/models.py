from datetime import date

from sqlalchemy import CheckConstraint, ForeignKey
from sqlalchemy.dialects.postgresql import ARRAY, TEXT
from sqlalchemy.orm import Mapped, mapped_column, relationship

from app.db import Base


class WebCategory(Base):
    __tablename__ = "web_categories"
    id: Mapped[int] = mapped_column(primary_key=True)
    code: Mapped[str] = mapped_column(unique=True)
    name: Mapped[str] = mapped_column(unique=True)
    summary: Mapped[str]
    position: Mapped[int]


class WebProduct(Base):
    __tablename__ = "web_products"
    __table_args__ = (CheckConstraint("slug ~ '^[a-z0-9]+(-[a-z0-9]+)*$'", name="slug"),)
    id: Mapped[int] = mapped_column(primary_key=True)
    category_id: Mapped[int] = mapped_column(ForeignKey("web_categories.id"))
    slug: Mapped[str] = mapped_column(unique=True)
    name: Mapped[str] = mapped_column(unique=True)
    drawing: Mapped[str]
    summary: Mapped[str]
    detail: Mapped[str]
    uses: Mapped[list[str]] = mapped_column(ARRAY(TEXT))
    published: Mapped[bool]
    category: Mapped[WebCategory] = relationship(lazy="joined")


class WebArticle(Base):
    __tablename__ = "web_articles"
    __table_args__ = (CheckConstraint("slug ~ '^[a-z0-9]+(-[a-z0-9]+)*$'", name="slug"),)
    id: Mapped[int] = mapped_column(primary_key=True)
    slug: Mapped[str] = mapped_column(unique=True)
    title: Mapped[str]
    drawing: Mapped[str]
    summary: Mapped[str]
    body: Mapped[str]
    published_on: Mapped[date | None]
    """Vacía mientras es un borrador."""
