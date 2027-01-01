"use client";

import { useState, useSyncExternalStore, type PointerEvent, type ReactNode } from "react";

import { Icon } from "../icon";
import { Road } from "../road";

const TOUCH = "(hover: none)";
const subscribe = (listen: () => void) => {
  const query = matchMedia(TOUCH);
  query.addEventListener("change", listen);
  return () => query.removeEventListener("change", listen);
};

/** Portada: al pasar el mouse se encienden los faros y las señales devuelven la luz. Sin mouse empiezan encendidos, y el botón los cambia. */
export function NightRoad({ children }: { children: ReactNode }) {
  const touch = useSyncExternalStore(subscribe, () => matchMedia(TOUCH).matches, () => false);
  const [chosen, setChosen] = useState<boolean | null>(null);
  const on = chosen ?? touch;
  const hover = (lit: boolean) => (event: PointerEvent) => { if (event.pointerType === "mouse") setChosen(lit); };
  return (
    <section className={`front${on ? " lit" : ""}`} onPointerEnter={hover(true)} onPointerLeave={hover(false)}>
      <div className="front-view"><Road name="via-noche" first /><Road name="via-faros" /></div>
      <div className="wrap front-body">
        {children}
        <div className="front-switch">
          <button type="button" className="btn clear" aria-pressed={on} onClick={() => setChosen(!on)}><Icon name={on ? "beam" : "beam-off"} size={22} />{on ? "Apagar los faros" : "Encender los faros"}</button>
          <p>{on ? "Una señal no tiene luz propia: devuelve la de los faros." : "Sin lámina retrorreflectiva, de noche se vería así."}</p>
        </div>
      </div>
    </section>
  );
}
