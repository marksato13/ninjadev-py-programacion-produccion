import type { Metadata } from "next";
import { redirect } from "next/navigation";

import { type IconName } from "@/components/icon";
import { Logo } from "@/components/logo";
import { Scene } from "@/components/scene";
import { Sign } from "@/components/ui";
import { currentUser } from "@/lib/current-user";
import { GREETING, plantClock, safeReturn, skyAt } from "@/lib/portal";
import { isDemo } from "@/lib/session";

import { SignInForm } from "./sign-in-form";

export const metadata: Metadata = { title: "Iniciar sesión" };

const STEPS: { icon: IconName; title: string; text: string }[] = [
  { icon: "week", title: "Programa", text: "la semana" },
  { icon: "people", title: "Prepara", text: "el día" },
  { icon: "progress", title: "Sigue", text: "el avance" },
];

export default async function SignInPage({ searchParams }: { searchParams: Promise<{ volver?: string }> }) {
  const back = safeReturn((await searchParams).volver);
  /* Si la API no responde, el formulario se enseña igual y es él quien lo dice. */
  if (await currentUser().catch(() => null)) redirect(back);
  const sky = skyAt(plantClock());
  return (
    <main className="portal">
      <Scene sky={sky} />
      <section className="gantry" aria-label="Qué es este portal">
        <div className="gantry-board">
          <Logo on="dark" size={52} />
          <p className="gantry-title">Sistema interno</p>
          <ul>
            {STEPS.map((step) => <li key={step.title}><Sign icon={step.icon} /><span><b>{step.title}</b> {step.text}</span></li>)}
          </ul>
        </div>
      </section>
      <section className="gate">
        <div className="hazard" aria-hidden="true" />
        <div className="gate-body">
          <h1>{GREETING[sky]}</h1>
          <p className="gate-lead">{back === "/sistema" ? "Entra y mira qué toca hoy en tu área." : "Entra para seguir donde lo dejaste."}</p>
          <SignInForm demo={isDemo(process.env)} back={back} />
        </div>
      </section>
    </main>
  );
}
