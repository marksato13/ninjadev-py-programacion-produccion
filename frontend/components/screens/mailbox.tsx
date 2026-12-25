"use client";

import Link from "next/link";
import { useRouter } from "next/navigation";
import { useState } from "react";

import type { ApiMail, ApiMails } from "@/lib/api";
import { hhmm, isoLabel } from "@/lib/calendar";
import { plural } from "@/lib/format";

import { useShell } from "../shell";
import { commit, notify, useRemote, useShown } from "../store";
import { Empty, Notice, PageHead, Pill } from "../ui";
import { openMail } from "./order-form";

const when = new Intl.DateTimeFormat("es-PE", { timeZone: "America/Lima", day: "numeric", month: "short", hour: "2-digit", minute: "2-digit", hourCycle: "h23" });
const STATUS = { pendiente: { tone: "warn", text: "Pendiente" }, registrado: { tone: "ok", text: "Registrado" }, descartado: { tone: "idle", text: "Descartado" } } as const;

/** Qué se entendió del correo, dicho para quien va a revisarlo. */
function reading({ read_with, draft }: ApiMail): string {
  if (read_with === "nada") return "No se reconoció un pedido.";
  const lines = plural(draft?.lines?.length ?? 0, "línea");
  return read_with === "tabla" ? `Se leyó el desglose: ${lines}.` : `La IA de prueba encontró ${lines}. Falta el desglose de actividades.`;
}

function Inbound({ mail, busy, run }: { mail: ApiMail; busy: boolean; run: (job: () => Promise<unknown>) => void }) {
  const { user } = useShell();
  const router = useRouter();
  const discarded = mail.status === "descartado";
  return (
    <li className="mail">
      <div className="card-head">
        <h3>{mail.subject || "Sin asunto"}</h3>
        <Pill {...STATUS[mail.status]} />
      </div>
      <p className="muted">{mail.sender}, {when.format(new Date(mail.received))}</p>
      <p>{reading(mail)}</p>
      {mail.problems.map((text) => <p key={text} className="error">{text}</p>)}
      <details>
        <summary>Leer el correo</summary>
        <p className="mail-body">{mail.body || "El correo no trae texto."}</p>
      </details>
      <div className="row">
        {mail.status === "registrado" ? <Link className="btn" href={`/programa?pedido=${encodeURIComponent(mail.order!)}`}>Ver {mail.order} en el programa</Link> : null}
        {mail.status === "pendiente" ? (
          <button type="button" className={mail.draft ? "btn primary" : "btn"} onClick={() => { openMail(user.user, mail); router.push("/pedidos"); }}>
            {mail.draft ? "Revisar el borrador" : "Registrar a mano"}<span className="sr"> de {mail.subject}</span>
          </button>
        ) : null}
        {mail.status !== "registrado" ? (
          <button type="button" className="btn quiet" disabled={busy} onClick={() => run(() => commit({ method: "PUT", path: `/mails/${mail.id}`, body: { discarded: !discarded }, message: discarded ? "Correo recuperado." : "Correo descartado.", undoable: false }))}>
            {discarded ? "Recuperar" : "Descartar"}<span className="sr"> {mail.subject}</span>
          </button>
        ) : null}
      </div>
    </li>
  );
}

export function Mailbox() {
  const { data, error } = useRemote<ApiMails>("/mails");
  const { demo } = useShown()!;
  const [busy, setBusy] = useState(false);
  const run = async (job: () => Promise<unknown>) => { setBusy(true); await job(); setBusy(false); };
  const copy = (text: string) => navigator.clipboard.writeText(text).then(() => notify("Texto copiado."), () => notify("El navegador no dejó copiar. Selecciona el texto a mano."));
  const waiting = data?.inbound.filter((m) => m.status === "pendiente").length ?? 0;

  return (
    <div className="stack wide-gap">
      <PageHead icon="mail" title="Correo" actions={demo ? (
        <button type="button" className="btn" disabled={busy} onClick={() => run(() => commit({ path: "/mails/sample", message: "Llegaron los correos de ejemplo.", undoable: false }))}>Traer correos de ejemplo</button>
      ) : null}>Los pedidos que llegan por correo y la hoja que se prepara cada tarde</PageHead>
      <Notice tone="idle" title="Modo de prueba"><p>No hay un buzón conectado: no entra ni sale ningún correo real.</p></Notice>
      {error ? <Notice tone="bad" live title={error}><p>La bandeja no se pudo cargar.</p></Notice> : null}
      {!data ? (error ? null : <div className="ghost" role="status"><span className="sr">Cargando el correo</span></div>) : (
        <div className="split-2">
          <section className="card">
            <div className="card-head"><h2>Recibidos</h2>{waiting ? <span className="muted">{plural(waiting, "pendiente")}</span> : null}</div>
            {data.inbound.length ? <ul className="mails">{data.inbound.map((m) => <Inbound key={m.id} mail={m} busy={busy} run={run} />)}</ul>
              : <Empty>Cuando llegue un pedido por correo, aquí verás el borrador para revisarlo.</Empty>}
          </section>
          <section className="card">
            <h2>Hoja del día siguiente</h2>
            <div className="stack">
              <p className="muted">Se prepara sola desde las {hhmm(data.sheet_at)} los días de trabajo.</p>
              <div className="row"><button type="button" className="btn" disabled={busy} onClick={() => run(() => commit({ path: "/mails/sheet", message: "Hoja preparada.", undoable: false }))}>{data.outbound.length ? "Rehacer con el programa actual" : "Preparar ahora"}</button></div>
              {data.outbound.length ? (
                <ul className="mails">
                  {data.outbound.map((m, i) => (
                    <li key={m.id} className="mail">
                      <h3>{m.subject}</h3>
                      <p className="muted">Preparada el {when.format(new Date(m.prepared))}. No se envió.</p>
                      <details open={i === 0}>
                        <summary>Leer la hoja del {isoLabel(m.day)}</summary>
                        <p className="mail-body">{m.body}</p>
                      </details>
                      <div className="row"><button type="button" className="btn" onClick={() => copy(m.body)}>Copiar el texto<span className="sr"> de la hoja del {isoLabel(m.day)}</span></button></div>
                    </li>
                  ))}
                </ul>
              ) : <Empty>Todavía no hay ninguna hoja preparada.</Empty>}
            </div>
          </section>
        </div>
      )}
    </div>
  );
}
