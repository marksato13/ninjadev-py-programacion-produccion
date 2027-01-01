"use client";

import { useState, type ReactNode } from "react";

import { Icon } from "../icon";
import { Road } from "../road";

/** Portada: la misma vía con los faros encendidos y apagados. Enseña la retrorreflexión mejor que un párrafo. */
export function NightRoad({ children }: { children: ReactNode }) {
  const [on, setOn] = useState(true);
  return (
    <section className={`front${on ? " lit" : ""}`}>
      <div className="front-view"><Road name="via-noche" /><Road name="via-faros" first /></div>
      <div className="wrap front-body">
        {children}
        <div className="front-switch">
          <button type="button" className="btn clear" aria-pressed={on} onClick={() => setOn(!on)}><Icon name={on ? "beam" : "beam-off"} size={22} />{on ? "Apagar los faros" : "Encender los faros"}</button>
          <p>{on ? "Una señal no tiene luz propia: devuelve la de los faros." : "Sin lámina retrorreflectiva, de noche se vería así."}</p>
        </div>
      </div>
    </section>
  );
}
