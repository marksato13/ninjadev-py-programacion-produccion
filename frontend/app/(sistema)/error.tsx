"use client";

import Link from "next/link";

export default function ErrorPage({ reset }: { reset: () => void }) {
  return (
    <section className="card message" role="alert">
      <h1>Esta pantalla no se pudo mostrar</h1>
      <p>Tus datos guardados siguen ahí. Vuelve a intentarlo; si se repite, restaura los datos de ejemplo desde tu cuenta, arriba a la derecha.</p>
      <div className="row"><button type="button" className="btn primary" onClick={reset}>Volver a intentarlo</button><Link className="btn" href="/">Ir al inicio</Link></div>
    </section>
  );
}
