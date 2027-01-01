"use client";

import { useState, type FormEvent } from "react";
import { encode } from "uqr";

import { request, type ApiRecoveryCodes, type ApiSecondFactor, type ApiSecondFactorStart } from "@/lib/api";

import { commit, notify, useRemote } from "./store";
import { Modal } from "./ui";

/** El código QR, dibujado aquí: la clave no sale a ningún servicio. */
function Qr({ text }: { text: string }) {
  const { data, size } = encode(text, { border: 3 });
  const path = data.flatMap((row, y) => row.map((on, x) => (on ? `M${x} ${y}h1v1h-1z` : ""))).join("");
  /* Siempre oscuro sobre claro, también en modo oscuro: así lo leen todas las cámaras. */
  return <svg className="qr" viewBox={`0 0 ${size} ${size}`} role="img" aria-label="Código QR para tu app de verificación" shapeRendering="crispEdges"><rect width={size} height={size} fill="#fff" /><path d={path} fill="#000" /></svg>;
}

export function SecondFactorDialog({ onClose }: { onClose: () => void }) {
  const { data, error: unread } = useRemote<ApiSecondFactor>("/session/second-factor");
  const [started, setStarted] = useState<ApiSecondFactorStart | null>(null);
  const [codes, setCodes] = useState<string[] | null>(null);
  const [value, setValue] = useState("");
  const [error, setError] = useState("");
  const [busy, setBusy] = useState(false);

  const field = (label: string, props: { type: string; autoComplete: string; maxLength: number }) => (
    <div className="field">
      <label htmlFor="sf-value">{label}</label>
      <input id="sf-value" key={label} data-focus value={value} onChange={(e) => setValue(e.target.value)} aria-invalid={error ? true : undefined} aria-describedby={error ? "sf-error" : undefined} {...props} />
      {error ? <p className="error" id="sf-error" role="alert">{error}</p> : null}
    </div>
  );

  return (
    <Modal title="Verificación en dos pasos" onClose={onClose}>
      {(close) => {
        const send = async (event: FormEvent) => {
          event.preventDefault();
          const typed = started ? value.trim() : value;
          if (!typed) {
            setError(started ? "Escribe los 6 números de tu app." : "Escribe tu contraseña actual.");
            return document.getElementById("sf-value")?.focus();
          }
          setBusy(true);
          setError("");
          try {
            if (started) setCodes((await request<ApiRecoveryCodes>("PUT", "/session/second-factor", { code: typed })).codes);
            else if (data?.on) {
              if (await commit({ path: "/session/second-factor/off", body: { current: typed }, message: "Ya entras solo con tu contraseña.", undoable: false })) return close();
            } else setStarted(await request<ApiSecondFactorStart>("POST", "/session/second-factor", { current: typed }));
            setValue("");
          } catch (problem) {
            setError(problem instanceof Error ? problem.message : "No se pudo guardar.");
          } finally {
            setBusy(false);
          }
        };
        if (codes) {
          return (
            <div className="stack">
              <p role="status"><b>Ya está activada.</b> Guarda estos códigos fuera del teléfono: cada uno te deja entrar una vez si lo pierdes. No se vuelven a mostrar.</p>
              <ul className="codes" aria-label="Códigos de recuperación">{codes.map((c) => <li key={c}><code>{c}</code></li>)}</ul>
              <div className="row end">
                <button type="button" className="btn" onClick={() => void navigator.clipboard.writeText(codes.join("\n")).then(() => notify("Códigos copiados."), () => notify("No se pudieron copiar. Apúntalos."))}>Copiar los códigos</button>
                <button type="button" className="btn primary" onClick={close}>Ya los guardé</button>
              </div>
            </div>
          );
        }
        if (!data) return unread ? <p className="error" role="alert">{unread}</p> : <p role="status">Cargando…</p>;
        return (
          <form className="stack" noValidate onSubmit={send}>
            {started ? (
              <>
                <p>Abre tu app de verificación, añade una cuenta y escanea este código.</p>
                <Qr text={started.uri} />
                <details><summary>No puedo escanearlo</summary><p>Escribe esta clave en la app: <code className="secret">{started.secret.match(/.{4}/g)!.join(" ")}</code></p></details>
                {field("Código de 6 números", { type: "text", autoComplete: "one-time-code", maxLength: 10 })}
              </>
            ) : (
              <>
                <p>{data.on
                  ? `Está activada: al entrar se pide un código de tu teléfono. Te quedan ${data.codes_left} códigos de recuperación.`
                  : "Además de la contraseña, al entrar se pedirá un código que cambia cada 30 segundos en tu teléfono. Necesitas una app como Google Authenticator, Microsoft Authenticator o Aegis."}</p>
                {field("Tu contraseña actual", { type: "password", autoComplete: "current-password", maxLength: 200 })}
              </>
            )}
            <div className="row end">
              <button type="button" className="btn" onClick={close}>Cancelar</button>
              <button className="btn primary" disabled={busy}>{started ? "Activar" : data.on ? "Quitar la verificación" : "Configurar mi teléfono"}</button>
            </div>
          </form>
        );
      }}
    </Modal>
  );
}
