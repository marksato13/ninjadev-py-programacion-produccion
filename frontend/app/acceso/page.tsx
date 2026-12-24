import type { Metadata } from "next";
import { cookies } from "next/headers";
import { redirect } from "next/navigation";

import { COOKIE, isDemo, readToken } from "@/lib/session";

import { SignInForm } from "./sign-in-form";

export const metadata: Metadata = { title: "Iniciar sesión" };

export default async function SignInPage() {
  if (readToken(process.env, (await cookies()).get(COOKIE)?.value)) redirect("/");
  return (
    <main className="signin">
      <section className="signin-brand">
        <div className="hazard" aria-hidden="true" />
        <p className="signin-title">Programación de producción</p>
        <p className="signin-lead">Qué hace cada área, con cuántas personas y si llega a tiempo.</p>
      </section>
      <section className="signin-panel">
        <div className="signin-box">
          <h1>Iniciar sesión</h1>
          <SignInForm demo={isDemo(process.env)} />
        </div>
      </section>
    </main>
  );
}
