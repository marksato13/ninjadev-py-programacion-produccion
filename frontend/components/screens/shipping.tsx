"use client";

import Link from "next/link";
import { useState } from "react";

import type { ApiCrew, ApiDispatch, ApiInstallation, ApiShippable } from "@/lib/api";
import { plusDays, shortDate } from "@/lib/format";
import { can } from "@/lib/roles";

import { DataTable, FormDialog, Remote, YES, type Field, type Values } from "../kit";
import { Logo } from "../logo";
import { useShell } from "../shell";
import { commit, notify, useRemote, useStatus } from "../store";
import { Empty, Notice, PageHead, Pill, Segmented } from "../ui";

const DISPATCH = {
  programado: { tone: "warn", text: "Programado" }, en_ruta: { tone: "warn", text: "En camino" }, entregado: { tone: "ok", text: "Entregado" }, anulado: { tone: "hold", text: "Anulado" },
} as const;
const WORK = {
  programada: { tone: "warn", text: "Programada" }, en_curso: { tone: "warn", text: "En obra" }, terminada: { tone: "ok", text: "Terminada" }, anulada: { tone: "hold", text: "Anulada" },
} as const;
const LATE = { tone: "bad", text: "Atrasada" } as const;
const isOpen = (d: ApiDispatch) => d.status === "programado" || d.status === "en_ruta";
const where = (d?: ApiDispatch): Field[] => [
  { name: "address", label: "Dirección", max: 200, span: true, value: d?.address },
  { name: "receiver", label: "Quién recibe", max: 120, optional: true, value: d?.receiver },
  { name: "transport", label: "Transporte", max: 120, optional: true, value: d?.transport },
  { name: "notes", label: "Notas", kind: "area", rows: 2, max: 1000, optional: true, value: d?.notes },
];

/* ---------- Despachos ---------- */

export function Dispatches() {
  const { user } = useShell();
  const runs = can(user, "instalaciones.editar");
  const [view, setView] = useState<"abiertos" | "cerrados">("abiertos");
  const [order, setOrder] = useState<string | null>(null);
  return (
    <>
      <PageHead icon="send" title="Despachos" actions={runs ? <button type="button" className="btn primary" onClick={() => setOrder("")}>Programar salida</button> : null}>Lo que ya puede salir y lo que va hacia cada cliente.</PageHead>
      <section className="stack">
        <h2>Listo para salir</h2>
        <Remote<ApiShippable[]> path="/shipping/ready">
          {(all) => all.length ? (
            <ul className="cards">
              {all.map((o) => (
                <li key={o.order} className="card stack">
                  <div><h3>{o.order}</h3><p className="muted">{o.customer || "Sin cliente anotado"}</p></div>
                  <ul>{o.lines.filter((l) => l.ready).map((l) => <li key={l.code}><b>{l.ready}</b> de {l.product} ({l.code})</li>)}</ul>
                  {runs ? <div><button type="button" className="btn small" onClick={() => setOrder(o.order)}>Programar salida<span className="sr"> de {o.order}</span></button></div> : null}
                </li>
              ))}
            </ul>
          ) : <Empty>Nada listo. Aparece aquí lo que está en almacén y aprobó Calidad.</Empty>}
        </Remote>
      </section>
      <section className="stack">
        <h2>Salidas</h2>
        <Remote<ApiDispatch[]> path="/shipping/dispatches">
          {(all) => {
            const open = all.filter(isOpen);
            return (
              <>
                <Segmented label="Qué salidas ver" value={view} onChange={setView} options={[{ value: "abiertos", label: `Por entregar (${open.length})` }, { value: "cerrados", label: `Cerradas (${all.length - open.length})` }]} />
                <DataTable caption="Salidas" rows={view === "abiertos" ? open : all.filter((d) => !isOpen(d))} empty={view === "abiertos" ? "No hay salidas por entregar." : "Todavía no se cerró ninguna."} bad={(d) => d.late} columns={[
                  { label: "Número", cell: (d) => <Link className="link" href={`/sistema/despachos/${d.id}`}>{d.number}</Link> },
                  { label: "Pedido", cell: (d) => <>{d.order}{d.customer ? `, ${d.customer}` : ""}</> },
                  { label: "Fecha", cell: (d) => shortDate(d.delivered_on ?? d.planned_on) },
                  { label: "Lleva", wide: true, cell: (d) => d.lines.map((l) => `${l.quantity} de ${l.product}`).join(", ") },
                  { label: "Estado", cell: (d) => <Pill {...(d.late ? { ...LATE, text: "Atrasado" } : DISPATCH[d.status])} /> },
                ]} />
              </>
            );
          }}
        </Remote>
      </section>
      {order !== null ? <DispatchForm order={order} onClose={() => setOrder(null)} /> : null}
    </>
  );
}

function DispatchForm({ order, onClose }: { order: string; onClose: () => void }) {
  const today = useStatus()!.day;
  const all = useRemote<ApiShippable[]>("/shipping/ready").data;
  if (!all) return null;
  const lines = all.flatMap((o) => o.lines.filter((l) => l.ready).map((l) => ({ ...l, order: o.order })));
  const fields: Field[] = [
    { name: "order", label: "Pedido", kind: "select", value: order, options: all.map((o) => ({ value: o.order, label: o.customer ? `${o.order}, ${o.customer}` : o.order })) },
    { name: "planned_on", label: "Cuándo sale", kind: "date", value: plusDays(today, 1) },
    ...lines.map((l): Field => ({ name: `l-${l.code}`, label: `${l.code}, ${l.product}`, kind: "number", min: 0, max: l.ready, span: true, value: String(l.ready), help: `Pueden salir ${l.ready}`, when: (v) => v.order === l.order })),
    ...where(),
  ];
  const save = (v: Values) => {
    const sent = lines.flatMap((l) => (Number(v[`l-${l.code}`]) > 0 ? [{ line: l.code, quantity: Number(v[`l-${l.code}`]) }] : []));
    if (!sent.length) { notify("Escribe cuánto sale de alguna O.P.P."); return Promise.resolve(false); }
    return commit({ path: "/shipping/dispatches", body: { order: v.order, planned_on: v.planned_on, address: v.address, receiver: v.receiver, transport: v.transport, notes: v.notes, lines: sent }, message: `Salida de ${v.order} programada.`, undoable: false });
  };
  return <FormDialog title="Programar salida" submit="Programar salida" onClose={onClose} fields={fields} onSave={save} />;
}

export function DispatchSheet({ id }: { id: number }) {
  return (
    <Remote<ApiDispatch[]> path="/shipping/dispatches">
      {(all) => { const item = all.find((d) => d.id === id); return item ? <Sheet item={item} /> : <Empty>Ese despacho no existe. <Link className="link" href="/sistema/despachos">Ver todos</Link></Empty>; }}
    </Remote>
  );
}

function Sheet({ item: d }: { item: ApiDispatch }) {
  const { user } = useShell();
  const runs = can(user, "instalaciones.editar");
  const [action, setAction] = useState<"edit" | "deliver" | "cancel" | "install" | null>(null);
  const close = () => setAction(null);
  const move = (status: string, message: string, text = "") => commit({ method: "PUT", path: `/shipping/dispatches/${d.id}/status`, body: { status, text }, message, undoable: false });
  return (
    <>
      <PageHead icon="send" title={d.number} actions={<Pill {...(d.late ? { ...LATE, text: "Atrasado" } : DISPATCH[d.status])} />}>{d.order}{d.customer ? `, ${d.customer}` : ""}. <Link className="link" href="/sistema/despachos">Todos los despachos</Link></PageHead>
      <div className="row no-print">
        {runs && d.status === "programado" ? <button type="button" className="btn primary" onClick={() => void move("en_ruta", `${d.number} salió.`)}>Marcar que salió</button> : null}
        {runs && d.status === "en_ruta" ? <button type="button" className="btn primary" onClick={() => setAction("deliver")}>Anotar entrega</button> : null}
        {runs && d.status !== "anulado" && !d.installation ? <button type="button" className="btn" onClick={() => setAction("install")}>Programar instalación</button> : null}
        <button type="button" className="btn" onClick={() => window.print()}>Imprimir hoja de salida</button>
        {runs && d.status === "programado" ? <button type="button" className="btn quiet" onClick={() => setAction("edit")}>Corregir</button> : null}
        {runs && isOpen(d) ? <button type="button" className="btn quiet" onClick={() => setAction("cancel")}>Anular</button> : null}
      </div>
      {d.reason ? <Notice tone="warn" title="Despacho anulado"><p>{d.reason}</p></Notice> : null}
      {d.installation ? <p className="no-print">Lo instala {d.installation}. <Link className="link" href="/sistema/instalaciones">Ver instalaciones</Link></p> : null}
      <article className="card quote-doc" aria-label={`Hoja de salida ${d.number}`}>
        <div className="doc-head">
          <div><Logo on="light" /><p className="muted">Empresa ficticia. Documento interno de demostración, no es una guía de remisión.</p></div>
          <div><h2>Hoja de salida {d.number}</h2><p>Pedido: {d.order}</p><p>Sale: {shortDate(d.planned_on)}</p></div>
        </div>
        <dl className="facts">
          <div><dt>Cliente</dt><dd>{d.customer || "Sin anotar"}</dd></div>
          <div><dt>Dirección</dt><dd>{d.address}</dd></div>
          <div><dt>Recibe</dt><dd>{d.receiver || "Sin anotar"}</dd></div>
          <div><dt>Transporte</dt><dd>{d.transport || "Sin anotar"}</dd></div>
          {d.delivered_on ? <div><dt>Entregado</dt><dd>{shortDate(d.delivered_on)}, a {d.received_by}</dd></div> : null}
        </dl>
        <div className="table-wrap"><table className="table">
          <caption className="sr">Qué lleva {d.number}</caption>
          <thead><tr><th scope="col">Producto</th><th scope="col">O.P.P.</th><th scope="col" className="num">Unidades</th></tr></thead>
          <tbody>{d.lines.map((l) => <tr key={l.code}><th scope="row">{l.product}</th><td data-label="O.P.P.">{l.code}</td><td className="num" data-label="Unidades">{l.quantity}</td></tr>)}</tbody>
        </table></div>
        {d.notes ? <p className="ticket-text">{d.notes}</p> : null}
      </article>
      {action === "edit" ? (
        <FormDialog title={`Corregir ${d.number}`} submit="Guardar cambios" onClose={close} fields={[{ name: "planned_on", label: "Cuándo sale", kind: "date", value: d.planned_on }, ...where(d)]}
          onSave={(v) => commit({ method: "PUT", path: `/shipping/dispatches/${d.id}`, body: v, message: `${d.number} corregido.`, undoable: false })} />
      ) : action === "deliver" ? (
        <FormDialog title="Anotar entrega" submit="Guardar entrega" onClose={close} fields={[{ name: "text", label: "Quién recibió", max: 120, span: true, value: d.receiver }]} onSave={(v) => move("entregado", `${d.number} entregado.`, v.text)} />
      ) : action === "cancel" ? (
        <FormDialog title={`Anular ${d.number}`} submit="Anular despacho" onClose={close} intro={<p>Lo que lleva vuelve a estar listo para salir.</p>} fields={[{ name: "text", label: "Por qué", max: 300, span: true }]} onSave={(v) => move("anulado", `${d.number} anulado.`, v.text)} />
      ) : action === "install" ? <InstallationForm dispatch={d} item={null} onClose={close} /> : null}
    </>
  );
}

/* ---------- Instalaciones ---------- */

export function Installations() {
  const { user } = useShell();
  const runs = can(user, "instalaciones.editar");
  const [view, setView] = useState<"abiertas" | "cerradas" | "cuadrillas">("abiertas");
  const [action, setAction] = useState<{ kind: "edit" | "end" | "cancel"; item: ApiInstallation } | null>(null);
  const move = (i: ApiInstallation, status: string, message: string, text = "") => commit({ method: "PUT", path: `/shipping/installations/${i.id}/status`, body: { status, text }, message, undoable: false });
  const close = () => setAction(null);
  return (
    <>
      <PageHead icon="install" title="Instalaciones">Qué cuadrilla va a cada obra. Se programan desde <Link className="link" href="/sistema/despachos">cada despacho</Link>.</PageHead>
      <Segmented label="Qué ver" value={view} onChange={setView} options={[{ value: "abiertas", label: "Por terminar" }, { value: "cerradas", label: "Cerradas" }, { value: "cuadrillas", label: "Cuadrillas" }]} />
      {view === "cuadrillas" ? <Crews edits={runs} /> : (
        <Remote<ApiInstallation[]> path="/shipping/installations">
          {(all) => {
            const rows = all.filter((i) => (i.status === "programada" || i.status === "en_curso") === (view === "abiertas")).toSorted((a, b) => a.starts_on.localeCompare(b.starts_on));
            return rows.length ? (
              <ul className="cards">
                {rows.map((i) => (
                  <li key={i.id} className="card stack">
                    <div className="card-head"><h2>{i.number}</h2><Pill {...(i.late ? LATE : WORK[i.status])} /></div>
                    <p><b>{i.crew}</b>, del {shortDate(i.starts_on)} al {shortDate(i.ends_on)}</p>
                    <p>{i.order}{i.customer ? `, ${i.customer}` : ""}<br />{i.address}</p>
                    <p className="muted">{i.status === "programada" && i.dispatch_status !== "entregado" ? `Espera la entrega de ${i.dispatch}.` : `Material: ${i.dispatch}.`}{i.finished_on ? ` Terminó el ${shortDate(i.finished_on)}; conforme: ${i.accepted_by}.` : ""}{i.reason ? ` Se anuló: ${i.reason}` : ""}</p>
                    {i.notes ? <p className="ticket-text">{i.notes}</p> : null}
                    {runs && view === "abiertas" ? (
                      <div className="row">
                        {i.status === "en_curso" ? <button type="button" className="btn small primary" onClick={() => setAction({ kind: "end", item: i })}>Terminar<span className="sr"> {i.number}</span></button>
                          : i.dispatch_status === "entregado" ? <button type="button" className="btn small primary" onClick={() => void move(i, "en_curso", `${i.number} en obra.`)}>Empezar<span className="sr"> {i.number}</span></button> : null}
                        {i.status === "programada" ? <button type="button" className="btn small" onClick={() => setAction({ kind: "edit", item: i })}>Cambiar fecha o cuadrilla<span className="sr"> de {i.number}</span></button> : null}
                        <button type="button" className="btn small quiet" onClick={() => setAction({ kind: "cancel", item: i })}>Anular<span className="sr"> {i.number}</span></button>
                      </div>
                    ) : null}
                  </li>
                ))}
              </ul>
            ) : <Empty>{view === "abiertas" ? "No hay instalaciones por terminar." : "Todavía no se cerró ninguna."}</Empty>;
          }}
        </Remote>
      )}
      {action?.kind === "edit" ? <InstallationForm dispatch={null} item={action.item} onClose={close} />
        : action?.kind === "end" ? <FormDialog title={`Terminar ${action.item.number}`} submit="Terminar instalación" onClose={close} fields={[{ name: "text", label: "Quién dio la conformidad", max: 120, span: true }]} onSave={(v) => move(action.item, "terminada", `${action.item.number} terminada.`, v.text)} />
        : action ? <FormDialog title={`Anular ${action.item.number}`} submit="Anular instalación" onClose={close} fields={[{ name: "text", label: "Por qué", max: 300, span: true }]} onSave={(v) => move(action.item, "anulada", `${action.item.number} anulada.`, v.text)} /> : null}
    </>
  );
}

function InstallationForm({ dispatch, item, onClose }: { dispatch: ApiDispatch | null; item: ApiInstallation | null; onClose: () => void }) {
  const today = useStatus()!.day;
  const crews = useRemote<ApiCrew[]>("/shipping/crews").data;
  if (!crews) return null;
  const arrival = dispatch ? dispatch.delivered_on ?? dispatch.planned_on : today;
  const start = item?.starts_on ?? (arrival > today ? arrival : today);
  return (
    <FormDialog title={item ? `Cambiar ${item.number}` : `Instalar ${dispatch!.number}`} submit={item ? "Guardar cambios" : "Programar instalación"} onClose={onClose}
      fields={[
        { name: "crew", label: "Cuadrilla", kind: "select", span: true, value: item ? String(item.crew_id) : "", options: crews.filter((c) => c.active || c.id === item?.crew_id).map((c) => ({ value: String(c.id), label: c.name })) },
        { name: "starts_on", label: "Empieza", kind: "date", value: start },
        { name: "ends_on", label: "Termina", kind: "date", value: item?.ends_on ?? start },
        { name: "notes", label: "Qué hay que hacer", kind: "area", rows: 3, max: 1000, optional: true, value: item?.notes },
      ]}
      onSave={(v) => commit({ method: item ? "PUT" : "POST", path: item ? `/shipping/installations/${item.id}` : "/shipping/installations", body: { crew: Number(v.crew), starts_on: v.starts_on, ends_on: v.ends_on, notes: v.notes, ...(dispatch ? { dispatch: dispatch.id } : {}) }, message: item ? `${item.number}: guardado.` : `Instalación de ${dispatch!.number} programada.`, undoable: false })} />
  );
}

function Crews({ edits }: { edits: boolean }) {
  const [editing, setEditing] = useState<ApiCrew | "new" | null>(null);
  const item = editing === "new" ? null : editing;
  return (
    <Remote<ApiCrew[]> path="/shipping/crews">
      {(all) => (
        <section className="stack">
          {edits ? <div className="row"><button type="button" className="btn" onClick={() => setEditing("new")}>Añadir cuadrilla</button></div> : null}
          <DataTable caption="Cuadrillas" rows={all} empty="Todavía no hay cuadrillas." columns={[
            { label: "Cuadrilla", cell: (c) => c.name },
            { label: "Responsable", cell: (c) => c.lead || "Sin anotar" },
            { label: "Teléfono", cell: (c) => (c.phone ? <a className="link" href={`tel:${c.phone.replace(/[^0-9+]/g, "")}`}>{c.phone}</a> : "Sin anotar") },
            { label: "Estado", cell: (c) => <Pill tone={c.active ? "ok" : "hold"} text={c.active ? "Activa" : "Inactiva"} /> },
            ...(edits ? [{ label: "", cell: (c: ApiCrew) => <button type="button" className="btn small" onClick={() => setEditing(c)}>Corregir<span className="sr"> {c.name}</span></button> }] : []),
          ]} />
          {editing ? <FormDialog title={item ? "Corregir cuadrilla" : "Añadir cuadrilla"} submit={item ? "Guardar cambios" : "Añadir cuadrilla"} onClose={() => setEditing(null)}
            fields={[
              { name: "name", label: "Nombre", max: 80, span: true, value: item?.name }, { name: "lead", label: "Responsable", max: 120, optional: true, value: item?.lead },
              { name: "phone", label: "Teléfono", kind: "tel", max: 30, optional: true, value: item?.phone }, ...(item ? [{ name: "active", label: "Sigue trabajando", kind: "check" as const, value: item.active ? YES : "" }] : []),
            ]}
            onSave={(v) => commit({ method: item ? "PUT" : "POST", path: item ? `/shipping/crews/${item.id}` : "/shipping/crews", body: { name: v.name, lead: v.lead, phone: v.phone, active: !item || v.active === YES }, message: `${v.name}: guardado.`, undoable: false })} /> : null}
        </section>
      )}
    </Remote>
  );
}
