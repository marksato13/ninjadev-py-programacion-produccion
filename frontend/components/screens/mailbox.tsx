"use client";

import Link from "next/link";
import { useRouter } from "next/navigation";
import { useState } from "react";

import type { ApiMail, ApiMailbox, ApiMails, ApiPrepared } from "@/lib/api";
import { hhmm } from "@/lib/calendar";
import { plural } from "@/lib/format";

import { useShell } from "../shell";
import { commit, notify, useRemote, useShown } from "../store";
import { Empty, Notice, PageHead, Pill } from "../ui";
import { openMail } from "./order-form";

const when = new Intl.DateTimeFormat("es-PE", { timeZone: "America/Lima", day: "numeric", month: "short", hour: "2-digit", minute: "2-digit", hourCycle: "h23" });
const STATUS = { pendiente: { tone: "warn", text: "Pendiente" }, registrado: { tone: "ok", text: "Registrado" }, descartado: { tone: "idle", text: "Descartado" } } as const;

type Run = (job: () => Promise<unknown>) => void;

/** Qué se entendió del correo, dicho para quien va a revisarlo. */
function reading({ read_with, draft }: ApiMail): string {
  if (read_with === "nada") return "No se reconoció un pedido.";
  const lines = plural(draft?.lines?.length ?? 0, "línea");
  return read_with === "tabla" ? `Se leyó el desglose: ${lines}.` : `La IA de prueba encontró ${lines}. Falta el desglose de actividades.`;
}

function Inbound({ mail, busy, run }: { mail: ApiMail; busy: boolean; run: Run }) {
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
        {mail.status === "registrado" ? <Link className="btn" href={`/sistema/programa?pedido=${encodeURIComponent(mail.order!)}`}>Ver {mail.order} en el programa</Link> : null}
        {mail.status === "pendiente" ? (
          <button type="button" className={mail.draft ? "btn primary" : "btn"} onClick={() => { openMail(user.user, mail); router.push("/sistema/pedidos"); }}>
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

const copy = (text: string) => navigator.clipboard.writeText(text).then(() => notify("Texto copiado."), () => notify("El navegador no dejó copiar. Selecciona el texto a mano."));

/** Lo que el sistema prepara solo. El más reciente se ve al abrirlo; los anteriores, por su asunto. */
function Prepared({ kind, title, when: note, mails, busy, run }: { kind: ApiPrepared["kind"]; title: string; when: string; mails: ApiPrepared[]; busy: boolean; run: Run }) {
  const own = mails.filter((m) => m.kind === kind);
  return (
    <section className="card">
      <h2>{title}</h2>
      <div className="stack">
        <p className="muted">{note}</p>
        <div className="row">
          <button type="button" className="btn" disabled={busy} onClick={() => run(() => commit({ path: "/mails/prepare", body: { kind }, message: "Preparado. No se envió.", undoable: false }))}>
            {own.length ? "Rehacer con el programa actual" : "Preparar ahora"}<span className="sr"> {title}</span>
          </button>
        </div>
        {own.length ? (
          <ul className="mails">
            {own.map((m) => (
              <li key={m.id} className="mail">
                <h3>{m.subject}</h3>
                <p className="muted">Preparado el {when.format(new Date(m.prepared))}. No se envió.</p>
                <details>
                  <summary>Leer el texto<span className="sr"> de {m.subject}</span></summary>
                  <p className="mail-body">{m.body}</p>
                </details>
                <div className="row"><button type="button" className="btn" onClick={() => copy(m.body)}>Copiar el texto<span className="sr"> de {m.subject}</span></button></div>
              </li>
            ))}
          </ul>
        ) : <Empty>Todavía no hay ninguno preparado.</Empty>}
      </div>
    </section>
  );
}

/** Si entran correos de verdad, y si algo lo impide. */
function Connection() {
  const { data, error } = useRemote<ApiMailbox>("/mailbox");
  const last = data?.read ? `Última lectura: ${when.format(new Date(data.read))}.` : "Todavía no se ha leído.";
  if (error) return <Notice tone="bad" live title={error}><p>No se sabe si el buzón está conectado.</p></Notice>;
  if (!data) return null;
  if (data.state === "conectado") return <Notice tone="idle" title="Buzón conectado, solo para leer"><p>{last} El sistema no envía, mueve ni borra nada en Outlook.</p></Notice>;
  if (data.state === "falla") return <Notice tone="bad" live title="No se pudo leer el buzón"><p>{data.problem} {last}</p></Notice>;
  if (data.state === "incompleto") return <Notice tone="warn" title="El buzón espera tus ajustes"><p>No se lee nada hasta elegir los remitentes y el plazo de borrado. <Link href="/sistema/ajustes?vista=correo">Completar los ajustes del correo</Link></p></Notice>;
  return <Notice tone="idle" title="Modo de prueba"><p>No hay un buzón conectado: no entra ni sale ningún correo real.</p></Notice>;
}

export function Mailbox() {
  const { data, error } = useRemote<ApiMails>("/mails");
  const { demo } = useShown()!;
  const [busy, setBusy] = useState(false);
  const run = async (job: () => Promise<unknown>) => { setBusy(true); await job(); setBusy(false); };
  const shared = { mails: data?.outbound ?? [], busy, run };
  const waiting = data?.inbound.filter((m) => m.status === "pendiente").length ?? 0;

  return (
    <div className="stack wide-gap">
      <PageHead icon="mail" title="Correo" actions={demo ? (
        <button type="button" className="btn" disabled={busy} onClick={() => run(() => commit({ path: "/mails/sample", message: "Llegaron los correos de ejemplo.", undoable: false }))}>Traer correos de ejemplo</button>
      ) : null}>Los pedidos que llegan por correo y lo que el sistema prepara para enviar</PageHead>
      <Connection />
      {error ? <Notice tone="bad" live title={error}><p>La bandeja no se pudo cargar.</p></Notice> : null}
      {!data ? (error ? null : <div className="ghost" role="status"><span className="sr">Cargando el correo</span></div>) : (
        <div className="split-2">
          <section className="card">
            <div className="card-head"><h2>Recibidos</h2>{waiting ? <span className="muted">{plural(waiting, "pendiente")}</span> : null}</div>
            {data.inbound.length ? <ul className="mails">{data.inbound.map((m) => <Inbound key={m.id} mail={m} busy={busy} run={run} />)}</ul>
              : <Empty>Cuando llegue un pedido por correo, aquí verás el borrador para revisarlo.</Empty>}
          </section>
          <div className="stack wide-gap">
            <Prepared {...shared} kind="riesgos" title="Aviso de O.P.P. en riesgo" when={`Se prepara solo desde las ${hhmm(data.risks_at)} los días de trabajo.`} />
            <Prepared {...shared} kind="hoja" title="Hoja del día siguiente" when={`Se prepara sola desde las ${hhmm(data.sheet_at)} los días de trabajo.`} />
            <Prepared {...shared} kind="semana" title="Resumen de la semana" when={`Se prepara solo el último día de trabajo de la semana, desde las ${hhmm(data.week_at)}.`} />
          </div>
        </div>
      )}
    </div>
  );
}
