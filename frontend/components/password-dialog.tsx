"use client";

import { useState, type FormEvent } from "react";

import { MIN_PASSWORD } from "@/lib/session";

import { commit } from "./store";
import { Modal } from "./ui";

export function PasswordDialog({ onClose }: { onClose: () => void }) {
  const [current, setCurrent] = useState("");
  const [next, setNext] = useState("");
  const [again, setAgain] = useState("");
  const [tried, setTried] = useState(false);
  const [saving, setSaving] = useState(false);
  const fields = [
    { id: "pw-current", label: "Contraseña actual", value: current, set: setCurrent, auto: "current-password", error: current ? "" : "Escribe tu contraseña actual." },
    { id: "pw-new", label: "Contraseña nueva", value: next, set: setNext, auto: "new-password", error: next.length >= MIN_PASSWORD ? "" : `Usa ${MIN_PASSWORD} caracteres o más.` },
    { id: "pw-again", label: "Repite la nueva", value: again, set: setAgain, auto: "new-password", error: again === next ? "" : "No coincide con la nueva." },
  ];
  return (
    <Modal title="Cambiar mi contraseña" onClose={onClose}>
      {(close) => {
        const save = async (event: FormEvent) => {
          event.preventDefault();
          setTried(true);
          const wrong = fields.find((f) => f.error);
          if (wrong) return document.getElementById(wrong.id)?.focus();
          setSaving(true);
          const saved = await commit({ method: "PUT", path: "/session/password", body: { current, new: next }, message: "Contraseña cambiada.", undoable: false });
          setSaving(false);
          if (saved) close();
        };
        return (
          <form className="stack" noValidate onSubmit={save}>
            {fields.map((f, i) => (
              <div className="field" key={f.id}>
                <label htmlFor={f.id}>{f.label}</label>
                <input id={f.id} type="password" data-focus={i === 0 ? true : undefined} maxLength={200} autoComplete={f.auto} value={f.value} onChange={(e) => f.set(e.target.value)} aria-invalid={tried && f.error ? true : undefined} aria-describedby={tried && f.error ? `${f.id}-error` : undefined} />
                {tried && f.error ? <p className="error" id={`${f.id}-error`} role="alert">{f.error}</p> : null}
              </div>
            ))}
            <p className="muted">Se cierra la sesión en los demás equipos donde hayas entrado con esta cuenta.</p>
            <div className="row end"><button type="button" className="btn" onClick={close}>Cancelar</button><button className="btn primary" disabled={saving}>{saving ? "Guardando" : "Cambiar la contraseña"}</button></div>
          </form>
        );
      }}
    </Modal>
  );
}
