import Link from "next/link";
import type { ReactNode } from "react";

import { Logo } from "@/components/logo";
import { SiteNav } from "@/components/site/nav";
import { CONTACT, SITE_LINKS } from "@/lib/site";

import "./web.css";

export default function SiteLayout({ children }: { children: ReactNode }) {
  return (
    <div className="site">
      <a className="skip" href="#contenido">Saltar al contenido</a>
      <aside className="demo-strip" aria-label="Aviso">Empresa ficticia. Este sitio es una demostración con datos inventados.</aside>
      <header className="site-head">
        <Link href="/" className="site-logo"><Logo on="light" size={42} /><span className="sr">, ir al inicio</span></Link>
        <SiteNav />
      </header>
      <main id="contenido" tabIndex={-1}>{children}</main>
      <footer className="site-foot">
        <div className="hazard" aria-hidden="true" />
        <div className="wrap foot-grid">
          <div>
            <Logo on="dark" size={42} />
            <p>Fabricamos e instalamos señales para carreteras, calles, plantas y edificios.</p>
          </div>
          <nav aria-label="Pie de página"><ul>{SITE_LINKS.map((l) => <li key={l.href}><Link href={l.href}>{l.label}</Link></li>)}</ul></nav>
          <address>
            <p>{CONTACT.address}</p><p>{CONTACT.hours}</p><p>{CONTACT.phone}</p><p>{CONTACT.email}</p>
            <p className="foot-note">Contacto inventado para la demostración.</p>
          </address>
          <p className="foot-staff"><Link href="/sistema">Acceso del personal</Link></p>
        </div>
      </footer>
    </div>
  );
}
