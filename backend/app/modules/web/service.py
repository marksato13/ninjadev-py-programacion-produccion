"""Lo que enseña la web pública. Quien tiene `web.editar` lo cambia; sin sesión solo se ve lo publicado."""

import re
import unicodedata
from datetime import date

from sqlalchemy import select
from sqlalchemy.orm import Session

from app.errors import RuleError, not_found
from app.modules.cuentas.service import Account
from app.modules.nucleo import service as nucleo

from .models import WebArticle, WebCategory, WebProduct

AREA = "web"


def slug_of(text: str) -> str:
    """Dirección a partir del nombre. Se fija al crear: cambiar el nombre no rompe los enlaces."""
    plain = unicodedata.normalize("NFD", text).encode("ascii", "ignore").decode().lower()
    return re.sub(r"[^a-z0-9]+", "-", plain).strip("-")


def categories(db: Session) -> list[WebCategory]:
    return list(db.scalars(select(WebCategory).order_by(WebCategory.position)))


def products(db: Session, *, drafts: bool = False) -> list[WebProduct]:
    query = select(WebProduct).join(WebCategory).order_by(WebCategory.position, WebProduct.id)
    return list(db.scalars(query if drafts else query.where(WebProduct.published)))


def product(db: Session, slug: str) -> WebProduct:
    found = db.scalar(select(WebProduct).where(WebProduct.slug == slug, WebProduct.published))
    if found is None:
        raise not_found("ese producto")
    return found


def articles(db: Session, today: date | None = None) -> list[WebArticle]:
    """Con `today`, solo lo que ya salió. Sin fecha, también borradores."""
    query = select(WebArticle).order_by(WebArticle.published_on.desc().nulls_first(), WebArticle.id)
    return list(db.scalars(query if today is None else query.where(WebArticle.published_on <= today)))


def article(db: Session, slug: str, today: date) -> WebArticle:
    found = db.scalar(select(WebArticle).where(WebArticle.slug == slug, WebArticle.published_on <= today))
    if found is None:
        raise not_found("ese artículo")
    return found


def _new_slug(db: Session, model: type[WebProduct] | type[WebArticle], text: str) -> str:
    slug = slug_of(text)
    if not slug:
        raise RuleError(422, "El nombre necesita alguna letra o número.")
    if db.scalar(select(model.id).where(model.slug == slug)):
        raise RuleError(409, "Ya hay otro con ese nombre.")
    return slug


def save_product(
    db: Session, user: Account, product_id: int | None, *, category: str, name: str, drawing: str, summary: str, detail: str, uses: list[str], published: bool,
) -> nucleo.Change:
    place = db.scalar(select(WebCategory).where(WebCategory.code == category))
    if place is None:
        raise not_found("esa categoría")
    if db.scalar(select(WebProduct.id).where(WebProduct.name == name, WebProduct.id != (product_id or 0))):
        raise RuleError(409, "Ya hay otro con ese nombre.")
    item = db.get(WebProduct, product_id) if product_id else WebProduct(slug=_new_slug(db, WebProduct, name))
    if item is None:
        raise not_found("ese producto")
    change = nucleo.record(db, user, "web", f"Producto de la web «{name}» {'corregido' if product_id else 'añadido'}.", area=AREA)
    item.category_id, item.name, item.drawing, item.summary, item.detail, item.uses, item.published = place.id, name, drawing, summary, detail, uses, published
    db.add(item)
    return change


def save_article(
    db: Session, user: Account, article_id: int | None, *, title: str, drawing: str, summary: str, body: str, published_on: date | None,
) -> nucleo.Change:
    item = db.get(WebArticle, article_id) if article_id else WebArticle(slug=_new_slug(db, WebArticle, title))
    if item is None:
        raise not_found("ese artículo")
    change = nucleo.record(db, user, "web", f"Artículo «{title}» {'corregido' if article_id else 'añadido'}.", area=AREA)
    item.title, item.drawing, item.summary, item.body, item.published_on = title, drawing, summary, body, published_on
    db.add(item)
    return change


def delete_article(db: Session, user: Account, article_id: int) -> nucleo.Change:
    item = db.get(WebArticle, article_id)
    if item is None:
        raise not_found("ese artículo")
    change = nucleo.record(db, user, "web", f"Artículo «{item.title}» eliminado.", area=AREA)
    db.delete(item)
    return change
