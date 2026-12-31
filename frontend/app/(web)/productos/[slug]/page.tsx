import type { Metadata } from "next";
import Link from "next/link";
import { notFound } from "next/navigation";

import { Drawing } from "@/components/site/drawing";
import { ProductLink } from "@/components/site/pieces";
import { getCatalog, getProduct } from "@/lib/site-data";

type Props = { params: Promise<{ slug: string }> };

export async function generateMetadata({ params }: Props): Promise<Metadata> {
  const product = await getProduct((await params).slug);
  return product ? { title: product.name, description: product.summary } : {};
}

export default async function ProductPage({ params }: Props) {
  const { slug } = await params;
  const [product, catalog] = await Promise.all([getProduct(slug), getCatalog()]);
  if (!product) notFound();
  const near = catalog.products.filter((p) => p.category.code === product.category.code && p.id !== product.id).slice(0, 4);
  return (
    <div className="wrap product-page">
      <nav className="crumbs" aria-label="Ruta de navegación">
        <ol><li><Link href="/productos">Productos</Link></li><li><Link href={`/productos?categoria=${product.category.code}`}>{product.category.name}</Link></li></ol>
      </nav>
      <article className="product-sheet">
        <div className="product-art"><Drawing name={product.drawing} /></div>
        <div>
          <h1>{product.name}</h1>
          <p className="product-lead">{product.summary}</p>
          <p>{product.detail}</p>
          {product.uses.length ? <><h2>Dónde se usa</h2><ul className="uses">{product.uses.map((u) => <li key={u}>{u}</li>)}</ul></> : null}
          <Link className="btn go" href={`/contacto?sobre=${encodeURIComponent(product.name)}`}>Cotizar este producto</Link>
        </div>
      </article>
      {near.length ? <section><h2>También en {product.category.name.toLowerCase()}</h2><ul className="products">{near.map((p) => <ProductLink key={p.id} product={p} />)}</ul></section> : null}
    </div>
  );
}
