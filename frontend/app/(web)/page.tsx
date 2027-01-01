import Link from "next/link";

import { Brands } from "@/components/site/brands";
import { Drawing } from "@/components/site/drawing";
import { NightRoad } from "@/components/site/night-road";
import { Checks, ProductLink } from "@/components/site/pieces";
import { longDate } from "@/lib/site";
import { getArticles, getCatalog } from "@/lib/site-data";

const FEATURED = ["guardavias-metalicos", "senales-reglamentarias", "marcas-elevadas", "espejos-convexos", "senales-de-seguridad"];

/* Es una secuencia de verdad: el orden en que un pedido recorre la empresa. */
const STEPS = [
  { title: "Vemos el sitio", text: "Con un plano, una foto o una visita definimos qué señal va, de qué tamaño y dónde." },
  { title: "Cotizamos por partida", text: "Fabricación, traslado e instalación, cada una con su cantidad y su fecha." },
  { title: "Fabricamos en planta", text: "Corte, soldadura, pintura, impresión y armado bajo el mismo techo." },
  { title: "Revisamos", text: "Medidas, textos, color y cantidad. Lo que no pasa vuelve al paso que corresponde." },
  { title: "Entregamos o instalamos", text: "La cuadrilla trabaja con el mismo expediente que la planta y deja foto de cada punto." },
];
const NEEDED = ["Qué señal o producto, aunque sea con una foto", "Cantidad y medidas aproximadas", "Dónde va: vía, planta, estacionamiento u obra", "Si también necesitas instalación", "Para cuándo lo necesitas en el sitio"];

export default async function HomePage() {
  const [catalog, articles] = await Promise.all([getCatalog(), getArticles()]);
  const featured = FEATURED.flatMap((slug) => catalog.products.find((p) => p.slug === slug) ?? []);
  const categories = catalog.categories.flatMap((c) => {
    const products = catalog.products.filter((p) => p.category.code === c.code);
    return products.length ? [{ ...c, count: products.length, drawing: products[0].drawing }] : [];
  });
  return (
    <>
      <NightRoad>
        <div className="front-text">
          <h1>Señales que se entienden a tiempo</h1>
          <p>Fabricamos e instalamos señalización y contención para carreteras, calles, plantas y edificios.</p>
          <div className="row"><Link className="btn go signal" href="/contacto">Pedir cotización</Link><Link className="btn go clear" href="/productos">Ver productos</Link></div>
        </div>
      </NightRoad>
      <Brands />

      <section className="wrap sectors">
        <div className="section-head"><h2>Qué necesitas señalizar</h2><Link href="/productos">Ver los {catalog.products.length} productos</Link></div>
        <nav aria-label="Categorías de productos">
          <ul>
            {categories.map((c) => (
              <li key={c.code}><Link href={`/productos?categoria=${c.code}`}><Drawing name={c.drawing} /><span><b>{c.name}</b><small>{c.count === 1 ? "1 producto" : `${c.count} productos`}</small></span></Link></li>
            ))}
          </ul>
        </nav>
      </section>

      <section className="process">
        <div className="wrap">
          <div><h2>Un solo equipo, del plano a la vía</h2><p>Quien cotiza, quien fabrica y quien instala miran el mismo pedido. Por eso la fecha que te damos es la que ya está en el programa de la planta.</p><Drawing name="instalacion" large /></div>
          <ol>{STEPS.map((s) => <li key={s.title}><h3>{s.title}</h3><p>{s.text}</p></li>)}</ol>
        </div>
      </section>

      {featured.length ? (
        <section className="wrap showcase">
          <div className="section-head"><h2>Lo que más sale de la planta</h2></div>
          <ul>{featured.map((p) => <ProductLink key={p.id} product={p} />)}</ul>
        </section>
      ) : null}

      <section className="wrap needed">
        <div>
          <h2>Para cotizar rápido, dinos esto</h2>
          <p>Si te falta un dato, envíalo igual: te decimos cómo conseguirlo.</p>
          <Link className="btn go" href="/contacto">Escribir mi pedido</Link>
        </div>
        <Checks items={NEEDED} />
      </section>

      {articles.length ? (
        <section className="wrap notes">
          <div className="section-head"><h2>Para decidir mejor</h2><Link href="/blog">Ver todos los artículos</Link></div>
          <ul>
            {articles.slice(0, 3).map((a) => (
              <li key={a.id}><Link href={`/blog/${a.slug}`}><Drawing name={a.drawing} /><div><h3>{a.title}</h3><p>{a.summary}</p><small>{longDate(a.published_on!)}</small></div></Link></li>
            ))}
          </ul>
        </section>
      ) : null}
    </>
  );
}
