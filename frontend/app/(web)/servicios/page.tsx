import type { Metadata } from "next";
import Link from "next/link";

import { Drawing } from "@/components/site/drawing";
import { AskBand, GuideHead } from "@/components/site/pieces";
import { SERVICES } from "@/lib/site";

export const metadata: Metadata = { title: "Servicios", description: "Instalación de señales, guardavías, tachas, hitos y estacionamientos, y medición de retrorreflexión." };

export default function ServicesPage() {
  return (
    <>
      <GuideHead title="Servicios" drawing="instalacion">Podemos instalar lo que fabricamos y revisar lo que ya tienes puesto.</GuideHead>
      <div className="wrap services">
        {SERVICES.map((s) => (
          <section key={s.id} id={s.id}>
            <Drawing name={s.drawing} />
            <div>
              <h2>{s.name}</h2>
              <p>{s.text}</p>
              <ul className="uses">{s.includes.map((i) => <li key={i}>{i}</li>)}</ul>
              <Link className="btn" href={`/contacto?sobre=${encodeURIComponent(s.name)}`}>Cotizar<span className="sr"> {s.name.toLowerCase()}</span></Link>
            </div>
          </section>
        ))}
      </div>
      <AskBand title="¿Varias cosas a la vez?" text="Una sola solicitud basta: fabricación, traslado e instalación." />
    </>
  );
}
