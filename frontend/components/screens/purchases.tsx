"use client";

import Link from "next/link";
import { useState } from "react";

import type { ApiMaterial, ApiPurchase, ApiPurchaseRequest, ApiSupplier } from "@/lib/api";
import { amount, money, moment, plural, plusDays, shortDate } from "@/lib/format";
import { fold } from "@/lib/portal";
import { can } from "@/lib/roles";

import { DataTable, FormDialog, newRows, Remote, Rows, rowsReady, YES, type Field } from "../kit";
import { useShell } from "../shell";
import { commit, useRemote, useStatus } from "../store";
import { Empty, Notice, PageHead, Pill, Segmented } from "../ui";

const ORDER = {
  emitida: { tone: "warn", text: "Por llegar" }, parcial: { tone: "warn", text: "Llegó una parte" }, recibida: { tone: "ok", text: "Recibida" }, anulada: { tone: "hold", text: "Anulada" },
} as const;
const orderState = (o: ApiPurchase) => (o.late ? { tone: "bad", text: "Atrasada" } as const : ORDER[o.status]);
const OPEN = (o: ApiPurchase) => o.status === "emitida" || o.status === "parcial";
const REQUEST = {
  pendiente: { tone: "warn", text: "Por comprar" }, en_orden: { tone: "idle", text: "En orden" }, atendido: { tone: "ok", text: "Llegó" }, rechazado: { tone: "hold", text: "Rechazado" },
} as const;

export function Purchases() {
  const { user } = useShell();
  const [view, setView] = useState<"pedidos" | "ordenes">("pedidos");
  const [making, setMaking] = useState<ApiPurchaseRequest[] | null>(null);
  const buys = can(user, "compras.editar");
  return (
    <>
      <PageHead icon="cart" title="Compras" actions={buys ? <button type="button" className="btn primary" onClick={() => setMaking([])}>Hacer orden</button> : null}>Lo que piden las áreas y las órdenes a proveedores.</PageHead>
      <Segmented label="Qué ver" value={view} onChange={setView} options={[{ value: "pedidos", label: "Requerimientos" }, { value: "ordenes", label: "Órdenes de compra" }]} />
      {view === "pedidos" ? <Asked buys={buys} onBuy={setMaking} /> : <Orders />}
      {making ? <OrderEditor asked={making} onClose={() => setMaking(null)} /> : null}
    </>
  );
}

function Asked({ buys, onBuy }: { buys: boolean; onBuy: (chosen: ApiPurchaseRequest[]) => void }) {
  const [chosen, setChosen] = useState<number[]>([]);
  const [dropping, setDropping] = useState<ApiPurchaseRequest | null>(null);
  const [closed, setClosed] = useState(false);
  return (
    <Remote<ApiPurchaseRequest[]> path="/purchases/requests">
      {(all) => {
        const pending = all.filter((r) => r.status === "pendiente");
        const picked = pending.filter((r) => chosen.includes(r.id));
        const rows = closed ? all.filter((r) => r.status !== "pendiente") : pending;
        return (
          <section className="stack">
            <div className="row">
              <button type="button" className="btn small" aria-pressed={closed} onClick={() => setClosed(!closed)}>{closed ? "Ver los que faltan comprar" : "Ver los ya atendidos"}</button>
              {buys && picked.length ? <button type="button" className="btn small primary" onClick={() => { onBuy(picked); setChosen([]); }}>Hacer orden con {plural(picked.length, "requerimiento")}</button> : null}
            </div>
            <DataTable caption="Requerimientos" rows={rows} empty={closed ? "Todavía no se atendió ninguno." : "No hay nada por comprar."} columns={[
              { label: "Material", cell: (r) => <>{r.code}, {r.material}</> },
              { label: "Cantidad", num: true, cell: (r) => amount(r.quantity, r.unit) },
              { label: "Para cuándo", cell: (r) => (r.needed_by ? shortDate(r.needed_by) : "Sin fecha") },
              { label: "Quién y por qué", wide: true, cell: (r) => <>{r.who}, {moment(r.asked_at)}{r.note ? <><br />{r.note}</> : null}{r.reason ? <><br />Se rechazó: {r.reason}</> : null}</> },
              { label: "Estado", cell: (r) => <Pill {...REQUEST[r.status]} text={r.order ? `${REQUEST[r.status].text}, ${r.order}` : REQUEST[r.status].text} /> },
              ...(buys ? [{ label: "", cell: (r: ApiPurchaseRequest) => r.status === "pendiente" ? (
                <div className="row">
                  <label className="check"><input type="checkbox" checked={chosen.includes(r.id)} onChange={(e) => setChosen((old) => (e.target.checked ? [...old, r.id] : old.filter((i) => i !== r.id)))} />Elegir<span className="sr"> {r.code}</span></label>
                  <button type="button" className="btn small quiet" onClick={() => setDropping(r)}>Rechazar<span className="sr"> {r.code}</span></button>
                </div>
              ) : r.status === "rechazado" ? <button type="button" className="btn small" onClick={() => void commit({ method: "PUT", path: `/purchases/requests/${r.id}/status`, body: { status: "pendiente" }, message: `${r.code} vuelve a estar por comprar.`, undoable: false })}>Recuperar<span className="sr"> {r.code}</span></button> : null }] : []),
            ]} />
            {dropping ? <FormDialog title="Rechazar requerimiento" submit="Rechazar" onClose={() => setDropping(null)} intro={<p>{amount(dropping.quantity, dropping.unit)} de {dropping.material}, pedido por {dropping.who}.</p>}
              fields={[{ name: "reason", label: "Por qué se rechaza", max: 300, span: true }]}
              onSave={(v) => commit({ method: "PUT", path: `/purchases/requests/${dropping.id}/status`, body: { status: "rechazado", reason: v.reason }, message: `Requerimiento de ${dropping.code} rechazado.`, undoable: false })} /> : null}
          </section>
        );
      }}
    </Remote>
  );
}

function Orders() {
  const [view, setView] = useState<"abiertas" | "cerradas">("abiertas");
  return (
    <Remote<ApiPurchase[]> path="/purchases/orders">
      {(all) => {
        const open = all.filter(OPEN);
        return (
          <section className="stack">
            <Segmented label="Qué órdenes ver" value={view} onChange={setView} options={[{ value: "abiertas", label: `Por llegar (${open.length})` }, { value: "cerradas", label: `Cerradas (${all.length - open.length})` }]} />
            <DataTable caption="Órdenes de compra" rows={view === "abiertas" ? open : all.filter((o) => !OPEN(o))} empty={view === "abiertas" ? "No hay órdenes por llegar." : "Todavía no se cerró ninguna."} bad={(o) => o.late} columns={[
              { label: "Número", cell: (o) => <Link className="link" href={`/sistema/compras/${o.id}`}>{o.number}</Link> },
              { label: "Proveedor", cell: (o) => o.supplier },
              { label: "Llega", cell: (o) => shortDate(o.expected_on) },
              { label: "Total sin impuesto", num: true, cell: (o) => money(o.total) },
              { label: "Estado", cell: (o) => <Pill {...orderState(o)} /> },
            ]} />
          </section>
        );
      }}
    </Remote>
  );
}

function OrderEditor({ asked, onClose }: { asked: ApiPurchaseRequest[]; onClose: () => void }) {
  const materials = useRemote<ApiMaterial[]>("/stock/materials").data;
  const suppliers = useRemote<ApiSupplier[]>("/purchases/suppliers").data;
  if (!materials || !suppliers) return null;
  return <OrderForm asked={asked} materials={materials.filter((m) => m.active)} suppliers={suppliers.filter((s) => s.active)} onClose={onClose} />;
}

function OrderForm({ asked, materials, suppliers, onClose }: { asked: ApiPurchaseRequest[]; materials: ApiMaterial[]; suppliers: ApiSupplier[]; onClose: () => void }) {
  const today = useStatus()!.day;
  /* Dos pedidos del mismo material van en una sola línea. */
  const [rows, setRows] = useState(() => {
    const sums = new Map<number, number>();
    for (const r of asked) sums.set(r.material_id, (sums.get(r.material_id) ?? 0) + r.quantity);
    return newRows([...sums].map(([id, quantity]) => ({ material: String(id), quantity: String(quantity) })));
  });
  const line: Field[] = [
    { name: "material", label: "Material", kind: "select", span: true, options: materials.map((m) => ({ value: String(m.id), label: `${m.code}, ${m.name} (${m.unit})` })) },
    { name: "quantity", label: "Cantidad", kind: "number", min: 0.01, max: 9_999_999, step: 0.01 },
    { name: "unit_price", label: "Precio sin impuesto", kind: "number", min: 0, max: 9_999_999, step: 0.01 },
  ];
  const total = rows.reduce((sum, r) => sum + (Number(r.values.quantity) || 0) * (Number(r.values.unit_price) || 0), 0);
  /* Si se quita de la orden un material pedido, su requerimiento sigue pendiente. */
  const covered = asked.filter((r) => rows.some((row) => row.values.material === String(r.material_id))).map((r) => r.id);
  return (
    <FormDialog title="Hacer orden de compra" submit="Emitir orden" onClose={onClose} blocked={!rowsReady(line, rows)}
      fields={[
        { name: "supplier", label: "Proveedor", kind: "select", options: suppliers.map((s) => ({ value: String(s.id), label: s.supplies ? `${s.name}: ${s.supplies}` : s.name })) },
        { name: "expected_on", label: "Cuándo llega", kind: "date", value: plusDays(today, 7) },
        { name: "notes", label: "Notas", kind: "area", rows: 2, max: 1000, optional: true },
      ]}
      onSave={(v) => commit({
        path: "/purchases/orders", undoable: false, message: "Orden de compra emitida.",
        body: { supplier: Number(v.supplier), expected_on: v.expected_on, notes: v.notes, requests: covered, lines: rows.map((r) => ({ material: Number(r.values.material), quantity: Number(r.values.quantity), unit_price: Number(r.values.unit_price) })) },
      })}
    >
      {(_, tried) => <><Rows title="Qué se compra" fields={line} rows={rows} onChange={setRows} tried={tried} add="Añadir material" /><p role="status">Suma sin impuesto: <b>{money(total)}</b></p></>}
    </FormDialog>
  );
}

export function PurchaseSheet({ id }: { id: number }) {
  return (
    <Remote<ApiPurchase[]> path="/purchases/orders">
      {(all) => { const order = all.find((o) => o.id === id); return order ? <Sheet order={order} /> : <Empty>Esa orden no existe. <Link className="link" href="/sistema/compras">Ver Compras</Link></Empty>; }}
    </Remote>
  );
}

function Sheet({ order: o }: { order: ApiPurchase }) {
  const { user } = useShell();
  const buys = can(user, "compras.editar");
  const [action, setAction] = useState<"receive" | "end" | null>(null);
  const some = o.lines.some((l) => l.received > 0);
  const waiting = o.lines.filter((l) => l.received < l.quantity);
  return (
    <>
      <PageHead icon="cart" title={o.number} actions={<Pill {...orderState(o)} />}>{o.supplier}. <Link className="link" href="/sistema/compras">Todas las compras</Link></PageHead>
      {OPEN(o) ? (
        <div className="row">
          {can(user, "compras.editar", "almacen.editar") ? <button type="button" className="btn primary" onClick={() => setAction("receive")}>Anotar lo que llegó</button> : null}
          {buys ? <button type="button" className="btn quiet" onClick={() => setAction("end")}>{some ? "Cerrar sin lo que falta" : "Anular la orden"}</button> : null}
        </div>
      ) : null}
      {o.late ? <Notice tone="bad" title={`Debía llegar el ${shortDate(o.expected_on)}`} /> : null}
      <dl className="card facts">
        <div><dt>Emitida</dt><dd>{shortDate(o.created_on)}</dd></div>
        <div><dt>Llega</dt><dd>{shortDate(o.expected_on)}</dd></div>
        <div><dt>Total sin impuesto</dt><dd>{money(o.total)}</dd></div>
        {o.notes ? <div><dt>Notas</dt><dd>{o.notes}</dd></div> : null}
        {o.reason ? <div><dt>{o.status === "anulada" ? "Se anuló" : "Se cerró"}</dt><dd>{o.reason}</dd></div> : null}
      </dl>
      <DataTable caption={`Líneas de ${o.number}`} rows={o.lines} empty="Sin líneas." columns={[
        { label: "Material", cell: (l) => <>{l.code}, {l.material}</> },
        { label: "Pedido", num: true, cell: (l) => amount(l.quantity, l.unit) },
        { label: "Llegó", num: true, cell: (l) => amount(l.received) },
        { label: "Precio", num: true, cell: (l) => money(l.unit_price) },
        { label: "Importe", num: true, cell: (l) => money(l.quantity * l.unit_price) },
      ]} />
      {action === "receive" ? (
        <FormDialog title="Anotar lo que llegó" submit="Guardar y meter a almacén" onClose={() => setAction(null)} intro={<p>Cambia a 0 lo que no llegó.</p>}
          fields={[...waiting.map((l): Field => ({ name: String(l.id), label: `${l.code}, ${l.material} (${l.unit})`, kind: "number", min: 0, max: l.quantity - l.received, step: 0.01, span: true, value: String(l.quantity - l.received), help: `Faltan ${amount(l.quantity - l.received, l.unit)}` })), { name: "note", label: "Guía o nota", max: 200, optional: true, span: true }]}
          onSave={({ note, ...v }) => commit({ path: `/purchases/orders/${o.id}/receipts`, body: { note, lines: Object.entries(v).filter(([, q]) => Number(q) > 0).map(([line, q]) => ({ line: Number(line), quantity: Number(q) })) }, message: `${o.number}: el material ya está en almacén.`, undoable: false })} />
      ) : action === "end" ? (
        <FormDialog title={some ? "Cerrar sin lo que falta" : "Anular la orden"} submit={some ? "Cerrar orden" : "Anular orden"} onClose={() => setAction(null)}
          intro={<p>{some ? "Lo que falta deja de contarse como en camino." : "Sus requerimientos vuelven a estar por comprar."}</p>} fields={[{ name: "reason", label: "Por qué", max: 300, span: true }]}
          onSave={(v) => commit({ method: "PUT", path: `/purchases/orders/${o.id}/status`, body: { status: some ? "recibida" : "anulada", reason: v.reason }, message: `${o.number} ${some ? "cerrada" : "anulada"}.`, undoable: false })} />
      ) : null}
    </>
  );
}

export function Suppliers() {
  const { user } = useShell();
  const buys = can(user, "compras.editar");
  const [text, setText] = useState("");
  const [editing, setEditing] = useState<ApiSupplier | "new" | null>(null);
  const words = fold(text).trim().split(/\s+/);
  const item = editing === "new" ? null : editing;
  return (
    <>
      <PageHead icon="truck" title="Proveedores" actions={buys ? <button type="button" className="btn primary" onClick={() => setEditing("new")}>Añadir proveedor</button> : null}>A quién se le compra cada material.</PageHead>
      <div className="card toolbar"><div className="field grow"><label htmlFor="pv-text">Buscar por nombre o por lo que vende</label><input id="pv-text" type="search" autoComplete="off" value={text} onChange={(e) => setText(e.target.value)} /></div></div>
      <Remote<ApiSupplier[]> path="/purchases/suppliers">
        {(all) => (
          <DataTable caption="Proveedores" rows={all.filter((s) => words.every((w) => fold(`${s.name} ${s.supplies}`).includes(w)))} empty={all.length ? "Ningún proveedor coincide." : "Todavía no hay proveedores."} columns={[
            { label: "Proveedor", cell: (s) => s.name },
            { label: "Vende", wide: true, cell: (s) => s.supplies },
            { label: "Contacto", wide: true, cell: (s) => <div className="row">{s.contact ? <span>{s.contact}</span> : null}{s.email ? <a className="link wrap" href={`mailto:${s.email}`}>{s.email}</a> : null}{s.phone ? <a className="link" href={`tel:${s.phone.replace(/[^0-9+]/g, "")}`}>{s.phone}</a> : null}</div> },
            { label: "Estado", cell: (s) => <Pill tone={s.active ? "ok" : "hold"} text={s.active ? "Activo" : "Inactivo"} /> },
            ...(buys ? [{ label: "", cell: (s: ApiSupplier) => <button type="button" className="btn small" onClick={() => setEditing(s)}>Corregir<span className="sr"> {s.name}</span></button> }] : []),
          ]} />
        )}
      </Remote>
      {editing ? (
        <FormDialog title={item ? "Corregir proveedor" : "Añadir proveedor"} submit={item ? "Guardar cambios" : "Añadir proveedor"} onClose={() => setEditing(null)}
          fields={[
            { name: "name", label: "Nombre", max: 160, span: true, value: item?.name },
            { name: "supplies", label: "Qué vende", max: 200, span: true, optional: true, value: item?.supplies },
            { name: "contact", label: "Contacto", max: 120, span: true, optional: true, value: item?.contact },
            { name: "email", label: "Correo", kind: "email", max: 200, optional: true, value: item?.email },
            { name: "phone", label: "Teléfono", kind: "tel", max: 30, optional: true, value: item?.phone },
            ...(item ? [{ name: "active", label: "Se le puede comprar", kind: "check" as const, value: item.active ? YES : "" }] : []),
          ]}
          onSave={({ active, ...v }) => commit({ method: item ? "PUT" : "POST", path: item ? `/purchases/suppliers/${item.id}` : "/purchases/suppliers", body: { ...v, active: !item || active === YES }, message: `${v.name}: guardado.`, undoable: false })} />
      ) : null}
    </>
  );
}
