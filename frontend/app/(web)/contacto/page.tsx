import type { Metadata } from "next";

import { AskForm } from "@/components/site/ask-form";
import { GuideHead } from "@/components/site/pieces";
import { CONTACT, SERVICES } from "@/lib/site";
import { getCatalog } from "@/lib/site-data";

export const metadata: Metadata = { title: "Contacto", description: "Pide una cotización de señales, contención o instalación." };

export default async function ContactPage({ searchParams }: { searchParams: Promise<{ sobre?: string | string[] }> }) {
  const [{ sobre }, catalog] = await Promise.all([searchParams, getCatalog()]);
  const products = catalog.products.map((p) => p.name);
  const services = SERVICES.map((s) => s.name);
  /* Solo vale un nombre de la lista: un enlace ajeno no puede escribir en el formulario. */
  const about = typeof sobre === "string" && [...products, ...services].includes(sobre) ? sobre : "";
  return (
    <>
      <GuideHead title="Pide tu cotización">Con la cantidad, las medidas y la fecha en obra ya podemos empezar.</GuideHead>
      <div className="wrap contact">
        <AskForm key={about} products={products} services={services} about={about} />
        <aside className="contact-side">
          <h2>También puedes</h2>
          <dl>
            <div><dt>Escribir</dt><dd>{CONTACT.email}</dd></div><div><dt>Llamar</dt><dd>{CONTACT.phone}</dd></div>
            <div><dt>Venir</dt><dd>{CONTACT.address}</dd></div><div><dt>Horario</dt><dd>{CONTACT.hours}</dd></div>
          </dl>
          <p className="muted">Datos inventados: ese correo y ese teléfono no existen.</p>
        </aside>
      </div>
    </>
  );
}
