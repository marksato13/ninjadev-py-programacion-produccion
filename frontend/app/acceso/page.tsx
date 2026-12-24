import type { Metadata } from "next";
import { cookies } from "next/headers";
import { redirect } from "next/navigation";

import { Logo } from "@/components/logo";
import { getBrand } from "@/lib/brand";
import { COOKIE, isDemo, readToken } from "@/lib/session";

import { Road } from "./road";
import { SignInForm } from "./sign-in-form";

export const metadata: Metadata = { title: "Iniciar sesión" };

export default async function SignInPage() {
  if (readToken(process.env, (await cookies()).get(COOKIE)?.value)) redirect("/");
  const brand = getBrand();
  return (
    <main className="signin">
      <section className="signin-brand">
        <div className="hazard" aria-hidden="true" />
        {brand ? <Logo brand={brand} on="dark" width={240} eager /> : null}
        <p className="signin-title">Programación de producción</p>
        <p className="signin-lead">Qué hace cada área, con cuántas personas y si llega a tiempo.</p>
        <Road />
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
