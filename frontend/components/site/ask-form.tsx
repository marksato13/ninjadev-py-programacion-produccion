"use client";

import Link from "next/link";
import { useState, useSyncExternalStore, type FormEvent } from "react";

import { ApiError, request } from "@/lib/api";

type Wrong = Partial<Record<"name" | "email" | "phone" | "message", string>>;

const never = () => () => {};

const EMAIL = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;

function check(data: Record<string, string>): Wrong {
  return {
    ...(!data.name && { name: "Escribe tu nombre." }),
    ...(data.email && !EMAIL.test(data.email) ? { email: "Revisa el correo: le falta algo, como en nombre@empresa.pe." } : !data.email && !data.phone && { email: "Deja un correo o un teléfono para poder responderte." }),
    ...(data.phone && !/^[0-9+() -]+$/.test(data.phone) && { phone: "Usa solo números, espacios y el signo +." }),
    ...(!data.message && { message: "Cuéntanos qué necesitas." }),
  };
}

export function AskForm({ products, services, about }: { products: string[]; services: string[]; about: string }) {
  const [wrong, setWrong] = useState<Wrong>({});
  const [trouble, setTrouble] = useState("");
  /* Antes de que la página responda, el navegador enviaría el formulario por su cuenta y los datos acabarían en la dirección. */
  const ready = useSyncExternalStore(never, () => true, () => false);
  const [state, setState] = useState<"writing" | "sending" | "sent">("writing");

  const send = async (event: FormEvent<HTMLFormElement>) => {
    event.preventDefault();
    const form = event.currentTarget;
    const data = Object.fromEntries([...new FormData(form)].map(([key, value]) => [key, String(value).trim()]));
    const found = check(data);
    setWrong(found);
    const first = Object.keys(found)[0];
    if (first) return form.querySelector<HTMLElement>(`[name="${first}"]`)?.focus();
    setState("sending");
    setTrouble("");
    try {
      await request("POST", "/public/requests", data);
      setState("sent");
    } catch (error) {
      setTrouble(error instanceof ApiError ? error.message : "No se pudo enviar.");
      setState("writing");
    }
  };

  const field = (name: keyof Wrong) => ({
    id: `ask-${name}`, name, "aria-invalid": wrong[name] ? true : undefined, "aria-describedby": wrong[name] ? `ask-${name}-error` : undefined,
  });
  const error = (name: keyof Wrong) => (wrong[name] ? <p className="error" id={`ask-${name}-error`} role="alert">{wrong[name]}</p> : null);

  if (state === "sent") {
    return (
      <section className="ask-done" role="status">
        <h2>Recibimos tu solicitud</h2>
        <p>Ventas ya la tiene en su bandeja. Como esto es una demostración, nadie te va a escribir ni a llamar.</p>
        <div className="row"><button type="button" className="btn primary" onClick={() => setState("writing")}>Enviar otra solicitud</button><Link className="btn" href="/productos">Volver a productos</Link></div>
      </section>
    );
  }
  return (
    <form className="ask" noValidate onSubmit={send}>
      <p className="ask-warning">Es una demostración: no escribas datos personales reales.</p>
      <div className="form-grid flush">
        <div className="field"><label htmlFor="ask-name">Nombre</label><input {...field("name")} maxLength={120} autoComplete="name" />{error("name")}</div>
        <div className="field"><label htmlFor="ask-company">Empresa (opcional)</label><input id="ask-company" name="company" maxLength={120} autoComplete="organization" /></div>
        <div className="field"><label htmlFor="ask-email">Correo</label><input {...field("email")} type="email" maxLength={200} autoComplete="email" />{error("email")}</div>
        <div className="field"><label htmlFor="ask-phone">Teléfono</label><input {...field("phone")} type="tel" maxLength={30} autoComplete="tel" />{error("phone")}</div>
      </div>
      <div className="field"><label htmlFor="ask-product">Qué te interesa</label>
        <select id="ask-product" name="product" defaultValue={about}>
          <option value="">Varios, o todavía no lo sé</option>
          <optgroup label="Productos">{products.map((p) => <option key={p}>{p}</option>)}</optgroup>
          <optgroup label="Servicios">{services.map((s) => <option key={s}>{s}</option>)}</optgroup>
        </select></div>
      <div className="field"><label htmlFor="ask-message">Qué necesitas</label>
        <textarea {...field("message")} rows={6} maxLength={2000} />{error("message")}</div>
      <div className="ask-trap" aria-hidden="true"><label htmlFor="ask-website">No llenes este campo</label><input id="ask-website" name="website" tabIndex={-1} autoComplete="off" /></div>
      {trouble ? <p className="error" role="alert">{trouble}</p> : null}
      <button type={ready ? "submit" : "button"} className="btn go" disabled={state === "sending"}>{state === "sending" ? "Enviando la solicitud" : "Enviar solicitud"}</button>
    </form>
  );
}
