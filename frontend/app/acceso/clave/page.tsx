import type { Metadata } from "next";

import { Logo } from "@/components/logo";
import { Road } from "@/components/road";
import { ThemeButton } from "@/components/theme-button";

import { NewPasswordForm } from "./new-password-form";

export const metadata: Metadata = { title: "Poner una contraseña nueva" };

export default function NewPasswordPage() {
  return (
    <main className="portal">
      <section className="portal-view" aria-label="Qué es este portal">
        <Road name="via-faros" first />
        <Logo on="dark" size={40} />
        <p>El trabajo de la planta, del pedido a la entrega.</p>
      </section>
      <section className="gate">
        <ThemeButton />
        <h1>Contraseña nueva</h1>
        <NewPasswordForm />
      </section>
    </main>
  );
}
