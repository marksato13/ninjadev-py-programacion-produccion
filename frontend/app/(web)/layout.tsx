import Link from "next/link";
import type { ReactNode } from "react";

import { Icon } from "@/components/icon";
import { Logo } from "@/components/logo";
import { SiteNav } from "@/components/site/nav";
import { CONTACT, SITE_LINKS, WHATSAPP_URL } from "@/lib/site";

import "./web.css";

export default function SiteLayout({ children }: { children: ReactNode }) {
  return (
    <div className="site">
      <a className="skip" href="#contenido">Saltar al contenido</a>
      <header className="site-head">
        <Link href="/" className="site-logo"><Logo on="light" size={36} /><span className="sr">, ir al inicio</span></Link>
        <SiteNav />
      </header>
      <main id="contenido" tabIndex={-1}>{children}</main>
      <footer className="site-foot">
        <div className="wrap foot-grid">
          <div>
            <Logo on="dark" size={36} />
            <p>Señalización y contención para carreteras, calles, plantas y edificios.</p>
          </div>
          <nav aria-label="Pie de página"><ul>{SITE_LINKS.map((l) => <li key={l.href}><Link href={l.href}>{l.label}</Link></li>)}</ul></nav>
          <address>
            <p><Icon name="place" />{CONTACT.address}</p><p><Icon name="clock" />{CONTACT.hours}</p><p><Icon name="phone" />{CONTACT.phone}</p><p><Icon name="mail" />{CONTACT.email}</p>
            <p className="foot-note">Marcas y contacto inventados para la demostración.</p>
          </address>
          <p className="foot-staff"><Link href="/sistema">Acceso del personal</Link></p>
        </div>
      </footer>
      <aside aria-label="WhatsApp"><a className="whatsapp" href={WHATSAPP_URL} target="_blank" rel="noopener noreferrer"><Icon name="whatsapp" size={28} /><span>Escríbenos por WhatsApp</span></a></aside>
    </div>
  );
}
