import Link from "next/link";

import { Scene } from "@/components/scene";
import { Drawing } from "@/components/site/drawing";
import { Headlights } from "@/components/site/headlights";
import { ProductLink } from "@/components/site/pieces";
import { plantClock, skyAt } from "@/lib/portal";
import { longDate } from "@/lib/site";
import { getArticles, getCatalog } from "@/lib/site-data";

const FEATURED = ["guardavias-metalicos", "senales-reglamentarias", "marcas-elevadas", "senales-de-seguridad", "espejos-convexos"];
/* Hacia dónde apunta la flecha de cada destino del panel, como en una señal de carretera. */
const TURN = [-90, -45, 0, 0, 45, 90];

const WORK = [
  { title: "Fabricación", text: "Cortamos, soldamos, pintamos, imprimimos y armamos en la misma planta. Cada pedido pasa un control antes de salir." },
  { title: "Instalación", text: "La cuadrilla que instala trabaja con el mismo expediente que la planta: medidas, ubicación y fecha." },
  { title: "Asesoría", text: "Si solo tienes un plano o una foto, te ayudamos a definir qué señal va, de qué tamaño y dónde." },
];

export default async function HomePage() {
  const [catalog, articles] = await Promise.all([getCatalog(), getArticles()]);
  const featured = FEATURED.flatMap((slug) => catalog.products.find((p) => p.slug === slug) ?? []);
  return (
    <>
      <section className="front">
        <Scene sky={skyAt(plantClock())} />
        <div className="wrap">
          <div className="front-sign">
            <Link className="exit-tab" href="/contacto">Pedir cotización</Link>
            <div className="front-panel">
              <h1>Señales que se entienden a tiempo</h1>
              <p>Fabricamos e instalamos señalización para carreteras, calles, plantas y edificios.</p>
              <nav aria-label="Categorías de productos">
                <ul>
                  {catalog.categories.map((c, i) => (
                    <li key={c.code}><Link href={`/productos?categoria=${c.code}`}>
                      <svg viewBox="0 0 24 24" width="28" height="28" aria-hidden="true" style={{ rotate: `${TURN[i % TURN.length]}deg` }}><path d="M12 22V4M4.500 11.500 12 3.500l7.500 8" fill="none" stroke="currentColor" strokeWidth="3.600" /></svg>
                      {c.name}
                    </Link></li>
                  ))}
                </ul>
              </nav>
            </div>
          </div>
        </div>
      </section>

      <section className="wrap lanes" aria-label="Qué hacemos">
        {WORK.map((w) => <div key={w.title}><h2>{w.title}</h2><p>{w.text}</p></div>)}
      </section>

      {featured.length ? (
        <section className="wrap showcase">
          <div className="section-head"><h2>Lo que más sale de la planta</h2><Link href="/productos">Ver los {catalog.products.length} productos</Link></div>
          <ul>{featured.map((p) => <ProductLink key={p.id} product={p} />)}</ul>
        </section>
      ) : null}

      <Headlights />

      {articles.length ? (
        <section className="wrap notes">
          <h2>Para decidir mejor</h2>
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
