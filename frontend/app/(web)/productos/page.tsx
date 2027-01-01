import type { Metadata } from "next";
import Form from "next/form";
import Link from "next/link";

import { AskBand, GuideHead, ProductLink } from "@/components/site/pieces";
import { fold } from "@/lib/portal";
import { getCatalog } from "@/lib/site-data";

export const metadata: Metadata = { title: "Productos", description: "Señales verticales, horizontales, de seguridad e industriales, contención y estacionamientos." };

type Search = { categoria?: string | string[]; buscar?: string | string[] };
const one = (value?: string | string[]) => (Array.isArray(value) ? value[0] : value) ?? "";

export default async function ProductsPage({ searchParams }: { searchParams: Promise<Search> }) {
  const [search, catalog] = await Promise.all([searchParams, getCatalog()]);
  const category = catalog.categories.find((c) => c.code === one(search.categoria));
  const text = one(search.buscar).trim().slice(0, 80);
  const words = fold(text).split(/\s+/).filter(Boolean);
  const found = catalog.products.filter((p) => (!category || p.category.code === category.code)
    && words.every((w) => fold(`${p.name} ${p.summary} ${p.uses.join(" ")} ${p.category.name}`).includes(w)));
  const groups = catalog.categories.map((c) => ({ ...c, products: found.filter((p) => p.category.code === c.code) })).filter((g) => g.products.length);
  const link = (code: string) => {
    const query = new URLSearchParams({ ...(code && { categoria: code }), ...(text && { buscar: text }) }).toString();
    return `/productos${query ? `?${query}` : ""}`;
  };
  return (
    <>
      <GuideHead title={category?.name ?? "Productos"}>{category?.summary ?? "Elige una categoría o busca por nombre o por el lugar donde lo vas a usar."}</GuideHead>
      <div className="wrap catalog">
        <aside>
          <Form action="/productos" scroll={false} className="catalog-search" role="search">
            {category ? <input type="hidden" name="categoria" value={category.code} /> : null}
            <div className="field"><label htmlFor="buscar">Buscar producto</label><input key={text} id="buscar" name="buscar" type="search" maxLength={80} defaultValue={text} /></div>
            <button className="btn primary">Buscar</button>
          </Form>
          <nav aria-label="Categorías">
            <ul>
              <li><Link href={link("")} scroll={false} aria-current={category ? undefined : "page"}>Todas</Link></li>
              {catalog.categories.map((c) => <li key={c.code}><Link href={link(c.code)} scroll={false} aria-current={category?.code === c.code ? "page" : undefined}>{c.name}</Link></li>)}
            </ul>
          </nav>
        </aside>
        <div>
          <p role="status" className="catalog-count">{found.length === 1 ? "1 producto" : `${found.length} productos`}{text ? ` para «${text}»` : ""}</p>
          {groups.map((g) => (
            <section key={g.code} aria-label={g.name}>
              {category ? null : <h2>{g.name}</h2>}
              <ul className="products">{g.products.map((p) => <ProductLink key={p.id} product={p} level={category ? 2 : 3} />)}</ul>
            </section>
          ))}
          {found.length ? null : <p className="empty">No encontramos ese producto. <Link href="/productos">Ver todos</Link> o <Link href="/contacto">pregúntanos</Link>: también fabricamos a medida.</p>}
        </div>
      </div>
      <AskBand title="¿No está en la lista?" text="Fabricamos a medida. Envíanos una foto o un plano cuando te respondamos." />
    </>
  );
}
