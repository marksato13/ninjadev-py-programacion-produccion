"use client";

import { useState } from "react";

import { Drawing } from "./drawing";

/** La misma señal de noche, con faros y sin ellos: explica la retrorreflexión mejor que un párrafo. */
export function Headlights() {
  const [on, setOn] = useState(true);
  return (
    <section className={`night${on ? " lit" : ""}`}>
      <div className="wrap night-grid">
        <div className="night-view" aria-hidden="true">
          <i className="beam" />
          <div className="night-sign"><Drawing name="preventiva" /></div>
        </div>
        <div>
          <h2>Una señal trabaja más de noche</h2>
          <p>No tiene luz propia: devuelve la de los faros hacia quien conduce. Apágalos y mira lo que queda.</p>
          <button type="button" className="btn go" aria-pressed={on} onClick={() => setOn(!on)}>{on ? "Apagar los faros" : "Encender los faros"}</button>
          <p className="night-note">Por eso medimos la retrorreflexión: una lámina gastada se ve bien de día y falla justo cuando hace falta.</p>
        </div>
      </div>
    </section>
  );
}
