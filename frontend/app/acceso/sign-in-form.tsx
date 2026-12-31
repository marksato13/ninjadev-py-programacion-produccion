"use client";

import { useActionState, useEffect, useRef, useState } from "react";

import { Icon } from "@/components/icon";
import { Notice } from "@/components/ui";

import { signIn } from "./actions";

const DEMO = [
  { user: "supervision", label: "Supervisión", text: "Programa, prioriza y sigue el avance" },
  { user: "planificacion", label: "Planificación", text: "Registra pedidos y actividades" },
];
const OTHERS = [
  { user: "ventas", label: "Ventas" }, { user: "almacen", label: "Almacén" }, { user: "compras", label: "Compras" }, { user: "calidad", label: "Calidad" },
  { user: "instalaciones", label: "Despacho e instalación" }, { user: "mantenimiento", label: "Mantenimiento" }, { user: "gerencia", label: "Gerencia" }, { user: "administracion", label: "Administración" },
];

export function SignInForm({ demo, back }: { demo: boolean; back: string }) {
  const [state, action, pending] = useActionState(signIn, {});
  const [visible, setVisible] = useState(false);
  const [caps, setCaps] = useState(false);
  const password = useRef<HTMLInputElement>(null);

  /* Tras un fallo el usuario se conserva: lo que hay que volver a escribir es la contraseña. */
  useEffect(() => {
    if (state.error && state.user) password.current?.focus();
  }, [state]);

  return (
    <>
      <form action={action} className="stack">
        <input type="hidden" name="volver" value={back} />
        {state.error ? <Notice tone="bad" live><p id="signin-error">{state.error}</p></Notice> : null}
        <div className="field">
          <label htmlFor="user">Usuario</label>
          <div className="input-icon">
            <Icon name="user" />
            <input
              id="user" name="user" type="text" required autoComplete="username" autoCapitalize="none" spellCheck={false} maxLength={80}
              defaultValue={state.user} key={state.user} aria-invalid={state.error ? true : undefined}
            />
          </div>
        </div>
        <div className="field">
          <label htmlFor="password">Contraseña</label>
          <div className="input-icon input-action">
            <Icon name="lock" />
            <input
              ref={password} id="password" name="password" type={visible ? "text" : "password"} required autoComplete="current-password" maxLength={200}
              aria-invalid={state.error ? true : undefined} aria-describedby={[state.error && "signin-error", caps && "caps"].filter(Boolean).join(" ") || undefined}
              onKeyUp={(e) => setCaps(e.getModifierState("CapsLock"))} onBlur={() => setCaps(false)}
            />
            <button type="button" className="icon-btn" aria-pressed={visible} aria-label="Mostrar la contraseña" onClick={() => setVisible(!visible)}>
              <Icon name={visible ? "eye-off" : "eye"} />
            </button>
          </div>
          {caps ? <p className="hint" id="caps">Las mayúsculas están activadas.</p> : null}
        </div>
        <button className="btn go block" disabled={pending}>{pending ? "Entrando…" : "Entrar al portal"}</button>
        <p className="hint">¿Olvidaste tu contraseña? Pide una nueva a quien administra el sistema.</p>
      </form>
      {demo ? (
        <section className="demo" aria-labelledby="demo-title">
          <h2 id="demo-title">Prueba sin cuenta</h2>
          <p className="hint">Los datos son inventados. Elige con qué rol entrar.</p>
          {DEMO.map((account) => (
            <form action={action} key={account.user}>
              <input type="hidden" name="volver" value={back} />
              <input type="hidden" name="user" value={account.user} />
              <input type="hidden" name="password" value="demo" />
              <button className="role" disabled={pending}>
                <span><b>Entrar como {account.label}</b><small>{account.text}</small></span><Icon name="right" />
              </button>
            </form>
          ))}
          <details>
            <summary>Entrar con otro cargo</summary>
            <form action={action} className="others">
              <input type="hidden" name="volver" value={back} />
              <input type="hidden" name="password" value="demo" />
              {OTHERS.map((account) => <button key={account.user} name="user" value={account.user} className="btn" disabled={pending}><span className="sr">Entrar como </span>{account.label}</button>)}
            </form>
          </details>
        </section>
      ) : null}
    </>
  );
}
