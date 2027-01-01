import type { Metadata } from "next";
import { redirect } from "next/navigation";

import { Logo } from "@/components/logo";
import { Road } from "@/components/road";
import { ThemeButton } from "@/components/theme-button";
import { currentUser } from "@/lib/current-user";
import { GREETING, plantClock, safeReturn, skyAt } from "@/lib/portal";
import { isDemo } from "@/lib/session";

import { SignInForm } from "./sign-in-form";

export const metadata: Metadata = { title: "Iniciar sesión" };

export default async function SignInPage({ searchParams }: { searchParams: Promise<{ volver?: string }> }) {
  const back = safeReturn((await searchParams).volver);
  /* Si la API no responde, el formulario se enseña igual y es él quien lo dice. */
  if (await currentUser().catch(() => null)) redirect(back);
  const sky = skyAt(plantClock());
  return (
    <main className="portal">
      <section className="portal-view" aria-label="Qué es este portal">
        <Road name="via-faros" first />
        <Logo on="dark" size={40} />
        <p>El trabajo de la planta, del pedido a la entrega.</p>
      </section>
      <section className="gate">
        <ThemeButton />
        <h1>{GREETING[sky]}</h1>
        <p className="gate-lead">{back === "/sistema" ? "Entra y mira qué toca hoy en tu área." : "Entra para seguir donde lo dejaste."}</p>
        <SignInForm demo={isDemo(process.env)} back={back} />
      </section>
    </main>
  );
}
