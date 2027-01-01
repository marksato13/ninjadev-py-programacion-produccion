"use client";

import { useState, type ReactNode } from "react";

import { Icon } from "../icon";

/* Marcas inventadas: ninguna es un proveedor real. Cada dibujo cuenta qué vende. */
const BRANDS: { name: string; sells: string; style: string; mark: ReactNode }[] = [
  { name: "Reflumbra", sells: "Láminas reflectivas", style: "wide", mark: <><path d="M4 30 20 4l16 26z" fill="var(--logo-amber)" /><path d="M20 15v21M12 26l-6 10M28 26l6 10" stroke="currentColor" strokeWidth="4" /></> },
  { name: "ACERONDO", sells: "Perfiles y tubos", style: "heavy", mark: <><path d="M3 8h34v7H25v10h12v7H3v-7h12V15H3z" fill="var(--logo-blue)" /></> },
  { name: "tintevar", sells: "Pintura industrial", style: "light", mark: <><path d="M20 3c8 10 13 16 13 22a13 13 0 0 1-26 0C7 19 12 13 20 3z" fill="var(--logo-red)" /><path d="M13 25a7 7 0 0 0 7 7" fill="none" stroke="#fff" strokeWidth="3" strokeLinecap="round" /></> },
  { name: "Fibronda", sells: "Fibra de vidrio", style: "wide", mark: <><path d="M3 12q8.5-9 17 0t17 0M3 21q8.5-9 17 0t17 0M3 30q8.5-9 17 0t17 0" fill="none" stroke="var(--logo-blue)" strokeWidth="4.5" strokeLinecap="round" /></> },
  { name: "TORNIVALIA", sells: "Pernos y anclajes", style: "narrow", mark: <><path d="M20 2 36 11v18l-16 9L4 29V11z" fill="currentColor" /><circle cx="20" cy="20" r="7.5" fill="var(--logo-amber)" /></> },
  { name: "Galvarena", sells: "Galvanizado en caliente", style: "heavy", mark: <><circle cx="20" cy="20" r="17" fill="var(--logo-blue)" /><path d="M8 24q6-6 12 0t12 0M10 16q5-5 10 0t10 0" fill="none" stroke="#fff" strokeWidth="3" strokeLinecap="round" /></> },
  { name: "vinilumbre", sells: "Vinilos para rotular", style: "light", mark: <><path d="M4 4h32v20L24 36H4z" fill="var(--logo-red)" /><path d="M36 24H24v12z" fill="var(--logo-amber)" /></> },
];

const row = (copy: boolean) => (
  <ul aria-hidden={copy || undefined}>
    {BRANDS.map((b) => <li key={b.name} className={b.style}><svg viewBox="0 0 40 40" width="44" height="44" aria-hidden="true">{b.mark}</svg><span><b>{b.name}</b><small>{b.sells}</small></span></li>)}
  </ul>
);

/** Franja de marcas en movimiento. Se detiene al pasar el mouse y con el botón; con movimiento reducido queda quieta. */
export function Brands() {
  const [paused, setPaused] = useState(false);
  return (
    <section className={`brands${paused ? " paused" : ""}`} aria-label="Marcas de materiales">
      <div className="brands-view"><div className="brands-track">{row(false)}{row(true)}</div></div>
      <button type="button" className="icon-btn" aria-label={paused ? "Mover las marcas" : "Detener las marcas"} onClick={() => setPaused(!paused)}><Icon name={paused ? "play" : "pause"} size={18} /></button>
    </section>
  );
}
