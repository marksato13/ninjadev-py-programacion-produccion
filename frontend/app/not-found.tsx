import type { Metadata } from "next";
import Link from "next/link";

import { RobotPicture } from "@/components/mascot";

export const metadata: Metadata = { title: "Página no encontrada" };

export default function NotFound() {
  return (
    <main className="lost">
      <section className="card message">
        <RobotPicture />
        <h1>Esta página no existe</h1>
        <p>Puede que el enlace esté incompleto o que la página haya cambiado de sitio.</p>
        <Link className="btn primary" href="/">Ir al inicio</Link>
      </section>
    </main>
  );
}
