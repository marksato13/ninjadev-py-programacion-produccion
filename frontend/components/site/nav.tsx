"use client";

import Link from "next/link";
import { usePathname } from "next/navigation";
import { useEffect, useRef } from "react";

import { SITE_LINKS } from "@/lib/site";

import { Icon } from "../icon";
import { ThemeButton } from "../theme-button";

export function SiteNav() {
  const path = usePathname();
  const panel = useRef<HTMLDivElement>(null);
  /* Al llegar a otra página el menú del teléfono ya no hace falta. */
  useEffect(() => { panel.current?.hidePopover(); }, [path]);
  const links = SITE_LINKS.map((l) => (
    <li key={l.href}><Link href={l.href} aria-current={path === l.href ? "page" : path.startsWith(`${l.href}/`) ? "true" : undefined} onClick={() => panel.current?.hidePopover()}>{l.label}</Link></li>
  ));
  return (
    <>
      <nav className="site-nav" aria-label="Principal"><ul>{links}</ul></nav>
      <Link className="btn go site-quote" href="/contacto">Pedir cotización</Link>
      <ThemeButton />
      <button type="button" className="icon-btn site-menu-btn" aria-label="Menú" popoverTarget="site-menu"><Icon name="menu" /></button>
      <div ref={panel} id="site-menu" popover="auto" className="site-menu">
        <nav aria-label="Menú"><ul>{links}</ul></nav>
        <Link className="btn go block" href="/contacto" onClick={() => panel.current?.hidePopover()}>Pedir cotización</Link>
      </div>
    </>
  );
}
