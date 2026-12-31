"use client";

import Link from "next/link";
import { useState } from "react";

import type { ApiMaterial, ApiMove, ApiOpenLine } from "@/lib/api";
import { amount, moment } from "@/lib/format";
import { fold } from "@/lib/portal";
import { can } from "@/lib/roles";

import { DataTable, FormDialog, Remote, YES, type Field } from "../kit";
import { useShell } from "../shell";
import { commit, useRemote } from "../store";
import { Empty, PageHead, Pill, Segmented } from "../ui";

const UNITS = ["unidad", "plancha", "tubo", "m", "m²", "kg", "galón", "litro", "bolsa", "rollo"];
const state = (m: ApiMaterial) =>
  !m.active ? { tone: "hold", text: "Inactivo" } as const
  : m.missing ? { tone: "bad", text: `Faltan ${amount(m.missing, m.unit)}` } as const
  : m.stock < m.min_stock || m.stock < m.reserved ? { tone: "warn", text: "Viene en camino" } as const
  : { tone: "ok", text: "Alcanza" } as const;

export function Stock() {
  const { user } = useShell();
  const [text, setText] = useState("");
  const [view, setView] = useState<"todos" | "faltan">("todos");
  const [adding, setAdding] = useState(false);
  const words = fold(text).trim().split(/\s+/);
  return (
    <>
      <PageHead icon="box" title="Almacén" actions={can(user, "almacen.editar") ? <button type="button" className="btn primary" onClick={() => setAdding(true)}>Añadir material</button> : null}>Qué hay, qué ya tiene destino y qué falta pedir.</PageHead>
      <Remote<ApiMaterial[]> path="/stock/materials">
        {(all) => {
          const short = all.filter((m) => m.missing > 0);
          const rows = (view === "faltan" ? short : all).filter((m) => words.every((w) => fold(`${m.code} ${m.name} ${m.place} ${m.needs.map((n) => n.line).join(" ")}`).includes(w)));
          return (
            <section className="stack">
              <div className="card toolbar">
                <Segmented label="Qué materiales ver" value={view} onChange={setView} options={[{ value: "todos", label: `Todos (${all.length})` }, { value: "faltan", label: `Faltan (${short.length})` }]} />
                <div className="field grow"><label htmlFor="st-text">Buscar por código, nombre, lugar u O.P.P.</label><input id="st-text" type="search" autoComplete="off" value={text} onChange={(e) => setText(e.target.value)} /></div>
              </div>
              <DataTable caption="Materiales" rows={rows} empty={view === "faltan" ? "No falta ningún material." : "Ningún material coincide."} bad={(m) => m.missing > 0} columns={[
                { label: "Material", cell: (m) => <Link className="link wrap" href={`/sistema/almacen/${m.id}`}>{m.code}, {m.name}</Link> },
                { label: "Hay", num: true, cell: (m) => amount(m.stock, m.unit) },
                { label: "Reservado", num: true, cell: (m) => amount(m.reserved) },
                { label: "En camino", num: true, cell: (m) => amount(m.incoming) },
                { label: "Lugar", cell: (m) => m.place || "Sin lugar" },
                { label: "Estado", cell: (m) => <Pill {...state(m)} /> },
              ]} />
            </section>
          );
        }}
      </Remote>
      {adding ? <MaterialForm item={null} onClose={() => setAdding(false)} /> : null}
    </>
  );
}

function MaterialForm({ item, onClose }: { item: ApiMaterial | null; onClose: () => void }) {
  const units = item && !UNITS.includes(item.unit) ? [item.unit, ...UNITS] : UNITS;
  return (
    <FormDialog title={item ? `Corregir ${item.code}` : "Añadir material"} submit={item ? "Guardar cambios" : "Añadir material"} onClose={onClose}
      fields={[
        { name: "code", label: "Código", max: 30, value: item?.code },
        { name: "unit", label: "Unidad", kind: "select", value: item?.unit ?? "", options: units.map((u) => ({ value: u, label: u })) },
        { name: "name", label: "Nombre", max: 120, span: true, value: item?.name },
        { name: "place", label: "Lugar", max: 60, optional: true, value: item?.place },
        { name: "min_stock", label: "Mínimo que debe haber", kind: "number", min: 0, max: 9_999_999, step: 0.01, value: String(item?.min_stock ?? 0) },
        ...(item ? [{ name: "active", label: "Se sigue usando", kind: "check" as const, value: item.active ? YES : "" }] : []),
      ]}
      onSave={({ active, min_stock, ...v }) => commit({ method: item ? "PUT" : "POST", path: item ? `/stock/materials/${item.id}` : "/stock/materials", body: { ...v, min_stock: Number(min_stock), active: !item || active === YES }, message: `${v.code}: guardado.`, undoable: false })} />
  );
}

export function StockItem({ id }: { id: number }) {
  return (
    <Remote<ApiMaterial[]> path="/stock/materials">
      {(all) => { const item = all.find((m) => m.id === id); return item ? <Sheet item={item} /> : <Empty>Ese material no existe. <Link className="link" href="/sistema/almacen">Ver todos</Link></Empty>; }}
    </Remote>
  );
}

type Action = "entrada" | "salida" | "conteo" | "need" | "edit" | "ask";
const MOVE = { entrada: "Entrada", salida: "Salida", conteo: "Conteo" } as const;

function Sheet({ item: m }: { item: ApiMaterial }) {
  const { user } = useShell();
  const keeps = can(user, "almacen.editar");
  const [action, setAction] = useState<Action | null>(null);
  const close = () => setAction(null);
  return (
    <>
      <PageHead icon="box" title={m.name} actions={<Pill {...state(m)} />}>{m.code}{m.place ? `, ${m.place}` : ""}. <Link className="link" href="/sistema/almacen">Todos los materiales</Link></PageHead>
      <div className="row">
        {keeps ? <>
          <button type="button" className="btn primary" onClick={() => setAction("salida")}>Entregar material</button>
          <button type="button" className="btn" onClick={() => setAction("entrada")}>Anotar entrada</button>
          <button type="button" className="btn" onClick={() => setAction("conteo")}>Anotar conteo</button>
          <button type="button" className="btn" onClick={() => setAction("need")}>Reservar para una O.P.P.</button>
          <button type="button" className="btn quiet" onClick={() => setAction("edit")}>Corregir ficha</button>
        </> : null}
        {can(user, "compras.pedir", "compras.editar") && m.active ? <button type="button" className="btn" onClick={() => setAction("ask")}>Pedir a Compras</button> : null}
      </div>
      <div className="split-2">
        <section className="stack">
          <h2>Movimientos</h2>
          <Remote<ApiMove[]> path={`/stock/materials/${m.id}/moves`}>
            {(moves) => (
              <DataTable caption={`Movimientos de ${m.code}`} rows={moves} empty="Todavía no hay movimientos." columns={[
                { label: "Qué", cell: (v) => MOVE[v.kind] },
                { label: "Cantidad", num: true, cell: (v) => `${v.quantity > 0 ? "+" : ""}${amount(v.quantity)}` },
                { label: "Para", cell: (v) => v.line ?? "" },
                { label: "Nota", cell: (v) => v.note, wide: true },
                { label: "Cuándo", cell: (v) => `${moment(v.at)}, ${v.who}` },
              ]} />
            )}
          </Remote>
        </section>
        <section className="stack">
          <h2>Existencia</h2>
          <dl className="card facts">
            <div><dt>Hay</dt><dd>{amount(m.stock, m.unit)}</dd></div>
            <div><dt>Reservado</dt><dd>{amount(m.reserved, m.unit)}</dd></div>
            <div><dt>En camino</dt><dd>{amount(m.incoming, m.unit)}</dd></div>
            <div><dt>Mínimo</dt><dd>{amount(m.min_stock, m.unit)}</dd></div>
            <div><dt>Falta pedir</dt><dd>{amount(m.missing, m.unit)}</dd></div>
          </dl>
          <h2>Reservas</h2>
          {m.needs.length ? (
            <ul className="stack">
              {m.needs.map((n) => (
                <li key={n.line} className="card">
                  <b>{n.line}</b>, {n.product}
                  <p className="muted">{n.issued >= n.quantity ? `Entregado: ${amount(n.issued, m.unit)}` : `Necesita ${amount(n.quantity, m.unit)}, entregado ${amount(n.issued)}`}</p>
                </li>
              ))}
            </ul>
          ) : <Empty>Ninguna O.P.P. lo tiene reservado.</Empty>}
        </section>
      </div>
      {action === "edit" ? <MaterialForm item={m} onClose={close} />
        : action === "ask" ? <AskForm item={m} onClose={close} />
        : action ? <MoveForm item={m} kind={action} onClose={close} /> : null}
    </>
  );
}

/** Lo que se escribe es lo que se entrega, lo que entra, lo que se contó o lo que se reserva. */
const QUANTITY = { entrada: "Cuánto entra", salida: "Cuánto se entrega", conteo: "Cuánto hay de verdad", need: "Cuánto necesita en total" } as const;
const TITLE = { entrada: "Anotar entrada", salida: "Entregar material", conteo: "Anotar conteo", need: "Reservar para una O.P.P." } as const;

function MoveForm({ item: m, kind, onClose }: { item: ApiMaterial; kind: "entrada" | "salida" | "conteo" | "need"; onClose: () => void }) {
  const lines = useRemote<ApiOpenLine[]>("/stock/lines").data;
  const toLine = kind === "salida" || kind === "need";
  if (toLine && !lines) return null;
  const waiting = m.needs.find((n) => n.issued < n.quantity);
  const options = (lines ?? []).map((l) => ({ value: l.code, label: `${l.code}, ${l.product}` }));
  const fields: Field[] = [
    ...(toLine ? [{ name: "line", label: "O.P.P.", kind: "select" as const, span: true, value: kind === "salida" ? waiting?.line ?? "" : undefined, optional: kind === "salida", options: kind === "salida" ? [{ value: "", label: "Ninguna, uso general" }, ...options] : options }] : []),
    { name: "quantity", label: `${QUANTITY[kind]} (${m.unit})`, kind: "number", min: kind === "conteo" || kind === "need" ? 0 : 0.01, max: 9_999_999, step: 0.01, help: kind === "need" ? "Escribe 0 para quitar la reserva." : undefined },
    ...(kind === "need" ? [] : [{ name: "note", label: kind === "conteo" ? "Por qué no coincide" : "Nota", max: 200, optional: true }]),
  ];
  return (
    <FormDialog title={TITLE[kind]} submit={kind === "need" ? "Guardar reserva" : kind === "salida" ? "Entregar" : "Guardar"} onClose={onClose} fields={fields} intro={<p>{m.name}: hay {amount(m.stock, m.unit)}, {amount(m.reserved)} con reserva.</p>}
      onSave={({ quantity, ...v }) => kind === "need"
        ? commit({ method: "PUT", path: `/stock/materials/${m.id}/needs`, body: { line: v.line, quantity: Number(quantity) }, message: Number(quantity) ? `${amount(Number(quantity), m.unit)} de ${m.code} para ${v.line}.` : `${v.line} ya no reserva ${m.code}.`, undoable: false })
        : commit({ path: `/stock/materials/${m.id}/moves`, body: { kind, quantity: Number(quantity), line: v.line ?? "", note: v.note }, message: `${MOVE[kind]} de ${m.code}: guardado.`, undoable: false })} />
  );
}

function AskForm({ item: m, onClose }: { item: ApiMaterial; onClose: () => void }) {
  return (
    <FormDialog title="Pedir a Compras" submit="Enviar pedido" onClose={onClose} intro={<p>{m.code}, {m.name}. {m.missing ? `Faltan ${amount(m.missing, m.unit)}.` : "Por ahora alcanza."}</p>}
      fields={[
        { name: "quantity", label: `Cantidad (${m.unit})`, kind: "number", min: 0.01, max: 9_999_999, step: 0.01, value: m.missing ? String(m.missing) : "" },
        { name: "needed_by", label: "Para cuándo", kind: "date", optional: true },
        { name: "note", label: "Para qué", max: 200, optional: true, span: true },
      ]}
      onSave={(v) => commit({ path: "/purchases/requests", body: { material: m.id, quantity: Number(v.quantity), needed_by: v.needed_by || null, note: v.note }, message: `Pedido de ${m.code} enviado a Compras.`, undoable: false })} />
  );
}
