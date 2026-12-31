"use client";

import Link from "next/link";

export default function ErrorPage({ reset }: { reset: () => void }) {
  return (
    <section className="card message" role="alert">
      <h1>Esta pantalla no se pudo mostrar</h1>
      <p>Lo que ya guardaste sigue en el servidor. Vuelve a intentarlo; si se repite, avisa a quien administra el sistema.</p>
      <div className="row"><button type="button" className="btn primary" onClick={reset}>Volver a intentarlo</button><Link className="btn" href="/sistema">Ir al inicio</Link></div>
    </section>
  );
}
