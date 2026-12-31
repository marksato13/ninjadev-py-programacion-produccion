"use client";

import { useState } from "react";

import type { ApiContact, ApiCustomer } from "@/lib/api";
import { plural } from "@/lib/format";
import { fold } from "@/lib/portal";
import { can } from "@/lib/roles";

import { FormDialog, Remote, YES } from "../kit";
import { useShell } from "../shell";
import { commit } from "../store";
import { Empty, PageHead, Pill } from "../ui";

type Editing = { kind: "customer"; item: ApiCustomer | null } | { kind: "contact"; owner: ApiCustomer; item: ApiContact | null } | { kind: "remove"; owner: ApiCustomer; item: ApiContact };

export function Customers() {
  const { user } = useShell();
  const sells = can(user, "ventas.editar");
  const [text, setText] = useState("");
  const [editing, setEditing] = useState<Editing | null>(null);
  const words = fold(text).trim().split(/\s+/);
  return (
    <>
      <PageHead icon="client" title="Clientes" actions={sells ? <button type="button" className="btn primary" onClick={() => setEditing({ kind: "customer", item: null })}>Añadir cliente</button> : null}>A quién se le vende y con quién se habla.</PageHead>
      <div className="card toolbar"><div className="field grow"><label htmlFor="cl-text">Buscar por cliente o contacto</label><input id="cl-text" type="search" autoComplete="off" value={text} onChange={(e) => setText(e.target.value)} /></div></div>
      <Remote<ApiCustomer[]> path="/sales/customers">
        {(all) => {
          const rows = all.filter((c) => words.every((w) => fold(`${c.name} ${c.contacts.map((p) => p.name).join(" ")}`).includes(w)));
          return (
            <>
              <p className="muted" role="status">{plural(rows.length, "cliente")}</p>
              {rows.length ? (
                <ul className="cards">
                  {rows.map((c) => (
                    <li key={c.id} className="card stack">
                      <div className="card-head"><h2>{c.name}</h2>{c.active ? null : <Pill tone="hold" text="Inactivo" />}</div>
                      {c.address ? <p className="muted">{c.address}</p> : null}
                      {c.notes ? <p>{c.notes}</p> : null}
                      <ul className="stack">
                        {c.contacts.map((p) => (
                          <li key={p.id}>
                            <b>{p.name}</b>{p.job ? `, ${p.job}` : ""}
                            <div className="row">
                              {p.email ? <a className="btn small" href={`mailto:${p.email}`}>{p.email}</a> : null}
                              {p.phone ? <a className="btn small" href={`tel:${p.phone.replace(/[^0-9+]/g, "")}`}>{p.phone}</a> : null}
                              {sells ? <><button type="button" className="btn small quiet" onClick={() => setEditing({ kind: "contact", owner: c, item: p })}>Corregir<span className="sr"> a {p.name}</span></button>
                                <button type="button" className="btn small quiet" onClick={() => setEditing({ kind: "remove", owner: c, item: p })}>Quitar<span className="sr"> a {p.name}</span></button></> : null}
                            </div>
                          </li>
                        ))}
                      </ul>
                      {sells ? <div className="row"><button type="button" className="btn small" onClick={() => setEditing({ kind: "contact", owner: c, item: null })}>Añadir contacto<span className="sr"> a {c.name}</span></button><button type="button" className="btn small" onClick={() => setEditing({ kind: "customer", item: c })}>Corregir cliente<span className="sr"> {c.name}</span></button></div> : null}
                    </li>
                  ))}
                </ul>
              ) : <Empty>{all.length ? "Ningún cliente coincide." : "Todavía no hay clientes."}</Empty>}
            </>
          );
        }}
      </Remote>
      {editing ? <Editor editing={editing} onClose={() => setEditing(null)} /> : null}
    </>
  );
}

function Editor({ editing, onClose }: { editing: Editing; onClose: () => void }) {
  if (editing.kind === "customer") {
    const { item } = editing;
    return (
      <FormDialog title={item ? "Corregir cliente" : "Añadir cliente"} submit={item ? "Guardar cambios" : "Añadir cliente"} onClose={onClose}
        fields={[
          { name: "name", label: "Nombre", max: 160, span: true, value: item?.name },
          { name: "address", label: "Dirección", max: 200, span: true, optional: true, value: item?.address },
          { name: "notes", label: "Notas", kind: "area", rows: 3, max: 1000, optional: true, value: item?.notes },
          ...(item ? [{ name: "active", label: "Se le puede cotizar", kind: "check" as const, value: item.active ? YES : "" }] : []),
        ]}
        onSave={({ active, ...v }) => commit({ method: item ? "PUT" : "POST", path: item ? `/sales/customers/${item.id}` : "/sales/customers", body: { ...v, active: !item || active === YES }, message: `${v.name}: guardado.`, undoable: false })} />
    );
  }
  const { owner, item } = editing;
  const base = `/sales/customers/${owner.id}/contacts`;
  if (editing.kind === "remove") {
    return <FormDialog title="Quitar contacto" submit="Quitar contacto" fields={[]} onClose={onClose} intro={<p>{editing.item.name} deja de figurar en {owner.name}. No se puede recuperar.</p>}
      onSave={() => commit({ method: "DELETE", path: `${base}/${editing.item.id}`, message: "Contacto quitado.", undoable: false })} />;
  }
  return (
    <FormDialog title={item ? "Corregir contacto" : "Añadir contacto"} submit={item ? "Guardar cambios" : "Añadir contacto"} onClose={onClose} intro={<p>De {owner.name}. Hace falta un correo o un teléfono.</p>}
      fields={[
        { name: "name", label: "Nombre", max: 120, value: item?.name },
        { name: "job", label: "Cargo", max: 80, optional: true, value: item?.job },
        { name: "email", label: "Correo", kind: "email", max: 200, optional: true, value: item?.email },
        { name: "phone", label: "Teléfono", kind: "tel", max: 30, optional: true, value: item?.phone },
      ]}
      onSave={(v) => commit({ method: item ? "PUT" : "POST", path: item ? `${base}/${item.id}` : base, body: v, message: `${v.name}: guardado.`, undoable: false })} />
  );
}
