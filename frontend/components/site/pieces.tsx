import Link from "next/link";
import type { ReactNode } from "react";

import type { ApiProduct } from "@/lib/api";

import { Drawing } from "./drawing";

/** Cabecera de una página interior: un panel de carretera más bajo que el de la portada. */
export function GuideHead({ title, children, drawing }: { title: string; children?: ReactNode; drawing?: string }) {
  return (
    <header className="guide-head">
      <div className="wrap">
        <div className="guide-panel">
          <div><h1>{title}</h1>{children ? <p>{children}</p> : null}</div>
          {drawing ? <Drawing name={drawing} /> : null}
        </div>
      </div>
    </header>
  );
}

export const ProductLink = ({ product, level = 3 }: { product: ApiProduct; level?: 2 | 3 }) => {
  const Title = level === 2 ? "h2" : "h3";
  return (
    <li className="product">
      <Link href={`/productos/${product.slug}`}>
        <Drawing name={product.drawing} />
        <Title>{product.name}</Title>
        <p>{product.summary}</p>
      </Link>
    </li>
  );
};

export function AskBand({ title, text, about }: { title: string; text: string; about?: string }) {
  return (
    <section className="ask-band">
      <div className="wrap">
        <div><h2>{title}</h2><p>{text}</p></div>
        <Link className="btn go" href={about ? `/contacto?sobre=${encodeURIComponent(about)}` : "/contacto"}>Pedir cotización</Link>
      </div>
    </section>
  );
}
