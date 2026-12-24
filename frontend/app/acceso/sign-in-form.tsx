"use client";

import { useActionState, useState } from "react";

import { Icon } from "@/components/icon";
import { Notice } from "@/components/ui";

import { signIn } from "./actions";

const DEMO = [
  { user: "supervision", label: "Supervisión" },
  { user: "planificacion", label: "Planificación" },
];

export function SignInForm({ demo }: { demo: boolean }) {
  const [state, action, pending] = useActionState(signIn, {});
  const [visible, setVisible] = useState(false);
  const [caps, setCaps] = useState(false);

  return (
    <>
      <form action={action} className="stack">
        {state.error ? <Notice tone="bad" live>{state.error}</Notice> : null}
        <div className="field">
          <label htmlFor="user">Usuario</label>
          <input
            id="user" name="user" type="text" required autoComplete="username" autoCapitalize="none" spellCheck={false}
            defaultValue={state.user} key={state.user} aria-invalid={state.error ? true : undefined}
          />
        </div>
        <div className="field">
          <label htmlFor="password">Contraseña</label>
          <div className="input-action">
            <input
              id="password" name="password" type={visible ? "text" : "password"} required autoComplete="current-password"
              aria-invalid={state.error ? true : undefined} aria-describedby={caps ? "caps" : undefined}
              onKeyUp={(e) => setCaps(e.getModifierState("CapsLock"))} onBlur={() => setCaps(false)}
            />
            <button type="button" className="icon-btn" aria-pressed={visible} aria-label="Mostrar la contraseña" onClick={() => setVisible(!visible)}>
              <Icon name={visible ? "eye-off" : "eye"} />
            </button>
          </div>
          {caps ? <p className="hint" id="caps">Las mayúsculas están activadas.</p> : null}
        </div>
        <button className="btn primary block" disabled={pending}>{pending ? "Entrando…" : "Entrar"}</button>
        <p className="hint">Si olvidaste tu contraseña, pide una nueva a quien administra el sistema.</p>
      </form>
      {demo ? (
        <section className="demo" aria-labelledby="demo-title">
          <h2 id="demo-title">Acceso de demostración</h2>
          <p>Todavía no hay usuarios configurados. Entra con una de estas cuentas; los datos son inventados.</p>
          <div className="row">
            {DEMO.map((account) => (
              <form action={action} key={account.user}>
                <input type="hidden" name="user" value={account.user} />
                <input type="hidden" name="password" value="demo" />
                <button className="btn" disabled={pending}>Entrar como {account.label}</button>
              </form>
            ))}
          </div>
        </section>
      ) : null}
    </>
  );
}
