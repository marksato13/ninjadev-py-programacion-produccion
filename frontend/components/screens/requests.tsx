"use client";

import Link from "next/link";
import { useState } from "react";

import type { ApiRequest } from "@/lib/api";
import { moment, plural } from "@/lib/format";
import { can } from "@/lib/roles";

import { FormDialog, Remote } from "../kit";
import { useShell } from "../shell";
import { commit } from "../store";
import { Empty, PageHead, Pill, Segmented } from "../ui";

const STATUS = {
  nueva: { tone: "warn", text: "Por atender" }, en_curso: { tone: "idle", text: "En atención" }, cotizada: { tone: "ok", text: "Cotizada" }, descartada: { tone: "hold", text: "Descartada" },
} as const;
const OPEN = (r: ApiRequest) => r.status === "nueva" || r.status === "en_curso";

export function Requests() {
  return (
    <>
      <PageHead icon="request" title="Solicitudes de la web">Lo que la gente pide desde la página de contacto.</PageHead>
      <Remote<ApiRequest[]> path="/sales/requests">{(all) => <List all={all} />}</Remote>
    </>
  );
}

function List({ all }: { all: ApiRequest[] }) {
  const { user } = useShell();
  const sells = can(user, "ventas.editar");
  const [view, setView] = useState<"abiertas" | "cerradas">("abiertas");
  const [dropping, setDropping] = useState<ApiRequest | null>(null);
  const open = all.filter(OPEN);
  const rows = view === "abiertas" ? open : all.filter((r) => !OPEN(r));
  const move = (r: ApiRequest, status: "nueva" | "en_curso", message: string) => void commit({ method: "PUT", path: `/sales/requests/${r.id}/status`, body: { status }, message, undoable: false });
  return (
    <section className="stack">
      <Segmented label="Qué solicitudes ver" value={view} onChange={setView} options={[{ value: "abiertas", label: `Abiertas (${open.length})` }, { value: "cerradas", label: `Cerradas (${all.length - open.length})` }]} />
      {rows.length ? (
        <ul className="stack">
          {rows.map((r) => (
            <li key={r.id} className="card ticket">
              <div className="card-head"><h2>{r.name}</h2><Pill {...STATUS[r.status]} /></div>
              <p className="muted">{[r.company, moment(r.received_at)].filter(Boolean).join(", ")}</p>
              {r.product ? <p><b>{r.product}</b></p> : null}
              <p className="ticket-text">{r.message}</p>
              {r.reason ? <p className="muted">Se descartó: {r.reason}</p> : null}
              <div className="row">
                {r.email ? <a className="btn small" href={`mailto:${r.email}`}>{r.email}</a> : null}
                {r.phone ? <a className="btn small" href={`tel:${r.phone.replace(/[^0-9+]/g, "")}`}>{r.phone}</a> : null}
                {!sells ? null : r.status === "nueva" ? <button type="button" className="btn small primary" onClick={() => move(r, "en_curso", `La solicitud de ${r.name} está en atención.`)}>Atender<span className="sr"> a {r.name}</span></button> : null}
                {sells && OPEN(r) ? <Link className={`btn small${r.status === "en_curso" ? " primary" : ""}`} href={`/sistema/cotizaciones?solicitud=${r.id}`}>Cotizar<span className="sr"> a {r.name}</span></Link> : null}
                {sells && OPEN(r) ? <button type="button" className="btn small quiet" onClick={() => setDropping(r)}>Descartar<span className="sr"> la de {r.name}</span></button> : null}
                {sells && r.status === "descartada" ? <button type="button" className="btn small" onClick={() => move(r, "nueva", `La solicitud de ${r.name} vuelve a estar por atender.`)}>Recuperar<span className="sr"> la de {r.name}</span></button> : null}
              </div>
            </li>
          ))}
        </ul>
      ) : <Empty>{view === "abiertas" ? "No hay solicitudes por atender." : "Todavía no se cerró ninguna."}</Empty>}
      <p className="muted" role="status">{plural(open.filter((r) => r.status === "nueva").length, "solicitud nueva", "solicitudes nuevas")}.</p>
      {dropping ? (
        <FormDialog
          title="Descartar solicitud" submit="Descartar" onClose={() => setDropping(null)} intro={<p>La de {dropping.name} pasa a cerradas. Puedes recuperarla después.</p>}
          fields={[{ name: "reason", label: "Por qué se descarta", max: 300, span: true }]}
          onSave={(v) => commit({ method: "PUT", path: `/sales/requests/${dropping.id}/status`, body: { status: "descartada", reason: v.reason }, message: `Solicitud de ${dropping.name} descartada.`, undoable: false })}
        />
      ) : null}
    </section>
  );
}
