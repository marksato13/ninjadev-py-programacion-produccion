"use client";

import Link from "next/link";
import { useActionState, useSyncExternalStore } from "react";

import { Notice } from "@/components/ui";
import { MIN_PASSWORD } from "@/lib/session";

import { setNewPassword } from "../actions";

/* El testigo va tras la almohadilla: el navegador no lo manda al servidor al abrir la página, así que no queda en sus registros. */
const watch = (changed: () => void) => {
  window.addEventListener("hashchange", changed);
  return () => window.removeEventListener("hashchange", changed);
};

export function NewPasswordForm() {
  const token = useSyncExternalStore(watch, () => location.hash.slice(1), () => null);
  const [state, action, pending] = useActionState(setNewPassword, {});
  if (state.done) {
    return (
      <div className="stack">
        <p role="status">Ya puedes entrar con tu contraseña nueva. Se cerraron las sesiones que tenías abiertas.</p>
        <Link className="btn go block" href="/acceso">Ir a iniciar sesión</Link>
      </div>
    );
  }
  if (token === "") return <Notice tone="bad"><p>A este enlace le falta una parte. Ábrelo completo, o pide otro a quien administra el sistema.</p></Notice>;
  return (
    <form action={action} className="stack">
      <p className="gate-lead">Solo la sabrás tú. Usa {MIN_PASSWORD} caracteres o más.</p>
      <input type="hidden" name="token" value={token ?? ""} />
      {state.error ? <Notice tone="bad" live><p id="new-error">{state.error}</p></Notice> : null}
      <div className="field"><label htmlFor="new">Contraseña nueva</label><input id="new" name="new" type="password" required minLength={MIN_PASSWORD} maxLength={200} autoComplete="new-password" aria-describedby={state.error ? "new-error" : undefined} /></div>
      <div className="field"><label htmlFor="again">Repite la contraseña nueva</label><input id="again" name="again" type="password" required maxLength={200} autoComplete="new-password" /></div>
      <button className="btn go block" disabled={pending || !token}>{pending ? "Guardando…" : "Guardar la contraseña"}</button>
    </form>
  );
}
