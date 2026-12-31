import type { Metadata } from "next";
import Link from "next/link";

export const metadata: Metadata = { title: "Página no encontrada" };

export default function NotFound() {
  return (
    <main className="lost">
      <div className="hazard" aria-hidden="true" />
      <section className="card message">
        <h1>Esta página no existe</h1>
        <p>Puede que el enlace esté incompleto o que la página haya cambiado de sitio.</p>
        <Link className="btn primary" href="/sistema">Ir al inicio</Link>
      </section>
    </main>
  );
}
