"""La web pública, sin sesión, y su edición."""

from datetime import date, datetime
from typing import Annotated

from fastapi import APIRouter, Depends, Path
from pydantic import BaseModel, ConfigDict, Field

from app import clock
from app.modules.cuentas.service import Account
from app.modules.nucleo import service as nucleo
from app.modules.tablero import schemas as out
from app.modules.ventas import service as ventas
from app.modules.web import service as web

from ..comun import Id, done
from ..deps import Db, Writer, allow
from ..schemas import Input, Line

router = APIRouter()
Editor = Annotated[Account, Depends(allow("web.editar"))]
Slug = Annotated[str, Path(pattern=r"^[a-z0-9-]{1,120}$")]
Drawing = Annotated[str, Field(pattern=r"^[a-z]{1,30}$")]


class CategoryOut(BaseModel):
    model_config = ConfigDict(from_attributes=True)
    code: str
    name: str
    summary: str


class ProductOut(BaseModel):
    model_config = ConfigDict(from_attributes=True)
    id: int
    slug: str
    name: str
    category: CategoryOut
    drawing: str
    summary: str
    detail: str
    uses: list[str]
    published: bool


class ArticleOut(BaseModel):
    model_config = ConfigDict(from_attributes=True)
    id: int
    slug: str
    title: str
    drawing: str
    summary: str
    body: str
    published_on: date | None


class CatalogOut(BaseModel):
    categories: list[CategoryOut]
    products: list[ProductOut]


class ContentOut(CatalogOut):
    articles: list[ArticleOut]


class ProductIn(Input):
    category: Annotated[str, Field(max_length=40)]
    name: Annotated[Line, Field(min_length=1, max_length=120)]
    drawing: Drawing
    summary: Annotated[Line, Field(min_length=1, max_length=200)]
    detail: Annotated[Line, Field(min_length=1, max_length=2000)]
    uses: Annotated[list[Annotated[Line, Field(min_length=1, max_length=120)]], Field(max_length=10)]
    published: bool


class ArticleIn(Input):
    title: Annotated[Line, Field(min_length=1, max_length=160)]
    drawing: Drawing
    summary: Annotated[Line, Field(min_length=1, max_length=300)]
    body: Annotated[Line, Field(min_length=1, max_length=20000)]
    published_on: date | None


class RequestIn(Input):
    name: Annotated[Line, Field(min_length=1, max_length=120)]
    company: Annotated[Line, Field(max_length=120)] = ""
    email: Annotated[Line, Field(max_length=200, pattern=r"^$|^[^\s@]+@[^\s@]+\.[^\s@]+$")] = ""
    phone: Annotated[Line, Field(max_length=30, pattern=r"^[0-9+() -]*$")] = ""
    product: Annotated[Line, Field(max_length=120)] = ""
    message: Annotated[Line, Field(min_length=1, max_length=2000)]
    website: Annotated[str, Field(max_length=200)] = ""
    """Campo oculto: una persona no lo ve, un programa suele llenarlo."""


class ReceivedOut(BaseModel):
    received_at: datetime


def _catalog(db: Db, *, drafts: bool) -> dict[str, object]:
    return {
        "categories": [CategoryOut.model_validate(c) for c in web.categories(db)],
        "products": [ProductOut.model_validate(p) for p in web.products(db, drafts=drafts)],
    }


@router.get("/public/products", tags=["web pública"])
def public_products(db: Db) -> CatalogOut:
    return CatalogOut.model_validate(_catalog(db, drafts=False))


@router.get("/public/products/{slug}", tags=["web pública"])
def public_product(slug: Slug, db: Db) -> ProductOut:
    return ProductOut.model_validate(web.product(db, slug))


@router.get("/public/articles", tags=["web pública"])
def public_articles(db: Db) -> list[ArticleOut]:
    return [ArticleOut.model_validate(a) for a in web.articles(db, clock.now().date())]


@router.get("/public/articles/{slug}", tags=["web pública"])
def public_article(slug: Slug, db: Db) -> ArticleOut:
    return ArticleOut.model_validate(web.article(db, slug, clock.now().date()))


@router.post("/public/requests", status_code=201, tags=["web pública"])
def receive(data: RequestIn, db: Db) -> ReceivedOut:
    now = clock.now()
    # A un programa se le responde igual, para que no aprenda; no se guarda nada.
    if not data.website:
        ventas.check_contact(data.email, data.phone)
        nucleo.lock(db)
        ventas.receive(db, now, **data.model_dump(exclude={"website"}))
    return ReceivedOut(received_at=now)


@router.get("/web", tags=["web"])
def content(db: Db, user: Editor) -> ContentOut:
    return ContentOut.model_validate(_catalog(db, drafts=True) | {"articles": [ArticleOut.model_validate(a) for a in web.articles(db)]})


@router.post("/web/products", status_code=201, tags=["web"])
def add_product(data: ProductIn, db: Writer, user: Editor) -> out.ChangeOut:
    return done(db, user, web.save_product(db, user, None, **data.model_dump()))


@router.put("/web/products/{item}", tags=["web"])
def edit_product(item: Id, data: ProductIn, db: Writer, user: Editor) -> out.ChangeOut:
    return done(db, user, web.save_product(db, user, item, **data.model_dump()))


@router.post("/web/articles", status_code=201, tags=["web"])
def add_article(data: ArticleIn, db: Writer, user: Editor) -> out.ChangeOut:
    return done(db, user, web.save_article(db, user, None, **data.model_dump()))


@router.put("/web/articles/{item}", tags=["web"])
def edit_article(item: Id, data: ArticleIn, db: Writer, user: Editor) -> out.ChangeOut:
    return done(db, user, web.save_article(db, user, item, **data.model_dump()))


@router.delete("/web/articles/{item}", tags=["web"])
def delete_article(item: Id, db: Writer, user: Editor) -> out.ChangeOut:
    return done(db, user, web.delete_article(db, user, item))
