"use client";

import { useRouter } from "next/navigation";
import { useState } from "react";

import { signOut } from "@/app/acceso/actions";

import { Logo } from "./logo";
import { Road } from "./road";
import { SecondFactorDialog } from "./second-factor-dialog";
import { Toast } from "./shell";
import { ThemeButton } from "./theme-button";

/** Lo único que ve quien tiene un cargo que pide los dos pasos y aún no los activó. La API tampoco le deja más. */
export function SecondFactorPending({ role }: { role: string }) {
  const [open, setOpen] = useState(false);
  const router = useRouter();
  return (
    <main className="portal">
      <section className="portal-view" aria-label="Qué es este portal">
        <Road name="via-faros" first />
        <Logo on="dark" size={40} />
        <p>El trabajo de la planta, del pedido a la entrega.</p>
      </section>
      <section className="gate">
        <ThemeButton />
        <div className="stack">
          <h1>Falta un paso</h1>
          <p>Tu cargo, {role}, pide la verificación en dos pasos. Ten a mano el teléfono y tu contraseña: se tarda un par de minutos y se hace una sola vez.</p>
          <button type="button" className="btn primary block" onClick={() => setOpen(true)}>Configurar la verificación</button>
          <form action={signOut}><button className="btn block">Cerrar sesión</button></form>
        </div>
      </section>
      {open ? <SecondFactorDialog onClose={() => { setOpen(false); router.refresh(); }} /> : null}
      <Toast />
    </main>
  );
}
