"use client";

import Link from "next/link";
import { useRouter } from "next/navigation";
import { useState } from "react";

import type { ApiCatalog, ApiCustomer, ApiQuote, ApiRequest } from "@/lib/api";
import { money, plusDays, shortDate } from "@/lib/format";
import { fold } from "@/lib/portal";
import { can } from "@/lib/roles";

import { DataTable, FormDialog, newRows, Remote, Rows, rowsReady, type Field } from "../kit";
import { Logo } from "../logo";
import { useShell } from "../shell";
import { commit, useRemote, useStatus } from "../store";
import { Empty, Notice, PageHead, Pill, Segmented } from "../ui";

const STATUS = {
  borrador: { tone: "idle", text: "Borrador" }, enviada: { tone: "warn", text: "Esperando respuesta" }, aceptada: { tone: "ok", text: "Aceptada, falta su pedido" }, rechazada: { tone: "hold", text: "No aceptada" }, pedido: { tone: "ok", text: "Con pedido" },
} as const;
const statusOf = (q: ApiQuote) => (q.expired ? { tone: "bad", text: "Vencida" } as const : STATUS[q.status]);
type View = "activas" | "cerradas";
const OPEN = (q: ApiQuote) => !["rechazada", "pedido"].includes(q.status);

export function Quotes({ from }: { from: number | null }) {
  const { user } = useShell();
  const router = useRouter();
  const sells = can(user, "ventas.editar");
  const [editing, setEditing] = useState(from !== null && sells);
  const [view, setView] = useState<View>("activas");
  const [text, setText] = useState("");
  const words = fold(text).trim().split(/\s+/);
  const close = () => { setEditing(false); if (from !== null) router.replace("/sistema/cotizaciones"); };
  return (
    <>
      <PageHead icon="quote" title="Cotizaciones" actions={sells ? <button type="button" className="btn primary" onClick={() => setEditing(true)}>Hacer cotización</button> : null}>Al aceptarse una, planificación la ve en Registro de pedido.</PageHead>
      <Remote<ApiQuote[]> path="/sales/quotes">
        {(all) => {
          const rows = all.filter((q) => OPEN(q) === (view === "activas") && words.every((w) => fold(`${q.number} ${q.customer} ${q.order ?? ""}`).includes(w)));
          const open = all.filter(OPEN).length;
          return (
            <section className="stack">
              <div className="card toolbar">
                <Segmented label="Qué cotizaciones ver" value={view} onChange={setView} options={[{ value: "activas", label: `Activas (${open})` }, { value: "cerradas", label: `Cerradas (${all.length - open})` }]} />
                <div className="field grow"><label htmlFor="qt-text">Buscar por número, cliente o pedido</label><input id="qt-text" type="search" autoComplete="off" value={text} onChange={(e) => setText(e.target.value)} /></div>
              </div>
              <DataTable caption="Cotizaciones" rows={rows} empty="Ninguna cotización coincide." bad={(q) => q.expired} columns={[
                { label: "Número", cell: (q) => <Link className="link" href={`/sistema/cotizaciones/${q.id}`}>{q.number}</Link> },
                { label: "Cliente", cell: (q) => q.customer },
                { label: "Vigente hasta", cell: (q) => shortDate(q.valid_until) },
                { label: "Total", num: true, cell: (q) => money(q.total) },
                { label: "Estado", cell: (q) => <Pill {...statusOf(q)} /> },
              ]} />
            </section>
          );
        }}
      </Remote>
      {editing ? <QuoteEditor from={from} item={null} onClose={close} /> : null}
    </>
  );
}

const LINE: Field[] = [
  { name: "product", label: "Producto", max: 200, list: "quote-products", span: true },
  { name: "quantity", label: "Cantidad", kind: "number", min: 1, max: 999_999 },
  { name: "unit_price", label: "Precio sin impuesto", kind: "number", min: 0, max: 9_999_999, step: 0.01 },
];
const NEW = "nuevo";

/** Espera los datos antes de abrir: el formulario nace ya relleno. */
function QuoteEditor(props: { from: number | null; item: ApiQuote | null; onClose: () => void }) {
  const customers = useRemote<ApiCustomer[]>("/sales/customers").data;
  const requests = useRemote<ApiRequest[]>("/sales/requests").data;
  const products = useRemote<ApiCatalog>("/public/products").data?.products;
  if (!customers || !requests) return null;
  return <QuoteForm {...props} customers={customers} source={requests.find((r) => r.id === props.from) ?? null} products={products?.map((p) => p.name) ?? []} />;
}

function QuoteForm({ item, source, customers, products, onClose }: { item: ApiQuote | null; source: ApiRequest | null; customers: ApiCustomer[]; products: string[]; onClose: () => void }) {
  const today = useStatus()!.day;
  const [rows, setRows] = useState(() => newRows(item ? item.lines.map((l) => ({ product: l.product, quantity: String(l.quantity), unit_price: String(l.unit_price) })) : source?.product ? [{ product: source.product }] : []));
  /* La solicitud puede ser de un cliente que ya está: se reconoce por el nombre de la empresa. */
  const known = source && customers.find((c) => fold(c.name) === fold(source.company || source.name));
  const subtotal = rows.reduce((sum, r) => sum + (Number(r.values.quantity) || 0) * (Number(r.values.unit_price) || 0), 0);
  return (
    <FormDialog
      title={item ? `Corregir ${item.number}` : "Hacer cotización"} submit="Guardar borrador" onClose={onClose} blocked={!rowsReady(LINE, rows)}
      intro={source ? <Notice tone="idle" title={`Pidió ${source.name}`}><p>{source.message}</p></Notice> : null}
      fields={[
        { name: "customer", label: "Cliente", kind: "select", value: item ? String(item.customer_id) : known ? String(known.id) : source ? NEW : "", options: [{ value: NEW, label: "Cliente nuevo" }, ...customers.filter((c) => c.active || c.id === item?.customer_id).map((c) => ({ value: String(c.id), label: c.name }))] },
        { name: "new_customer", label: "Nombre del cliente nuevo", max: 160, value: source ? source.company || source.name : "", when: (v) => v.customer === NEW },
        { name: "valid_until", label: "Vigente hasta", kind: "date", value: item?.valid_until ?? plusDays(today, 15) },
        { name: "delivery_days", label: "Días de trabajo para entregar", kind: "number", min: 1, max: 365, optional: true, value: item?.delivery_days ? String(item.delivery_days) : "" },
        { name: "notes", label: "Condiciones o notas", kind: "area", rows: 2, max: 1000, optional: true, value: item?.notes },
      ]}
      onSave={(v) => commit({
        method: item ? "PUT" : "POST", path: item ? `/sales/quotes/${item.id}` : "/sales/quotes", undoable: false, message: item ? `${item.number} corregida.` : "Cotización guardada como borrador.",
        body: {
          customer: v.customer === NEW ? null : Number(v.customer), new_customer: v.new_customer ?? "", request: item ? null : source?.id ?? null, valid_until: v.valid_until, delivery_days: v.delivery_days ? Number(v.delivery_days) : null, notes: v.notes,
          lines: rows.map((r) => ({ product: r.values.product.trim(), quantity: Number(r.values.quantity), unit_price: Number(r.values.unit_price) })),
        },
      })}
    >
      {(_, tried) => (
        <>
          <datalist id="quote-products">{products.map((p) => <option key={p} value={p} />)}</datalist>
          <Rows title="Qué se cotiza" fields={LINE} rows={rows} onChange={setRows} tried={tried} add="Añadir línea" />
          <p role="status">Suma sin impuesto: <b>{money(subtotal)}</b></p>
        </>
      )}
    </FormDialog>
  );
}

export function QuoteSheet({ id }: { id: number }) {
  return (
    <Remote<ApiQuote[]> path="/sales/quotes">
      {(all) => { const quote = all.find((q) => q.id === id); return quote ? <Sheet quote={quote} /> : <Empty>Esa cotización no existe. <Link className="link" href="/sistema/cotizaciones">Ver todas</Link></Empty>; }}
    </Remote>
  );
}

function Sheet({ quote: q }: { quote: ApiQuote }) {
  const { user } = useShell();
  const sells = can(user, "ventas.editar");
  const [open, setOpen] = useState<"edit" | "reject" | null>(null);
  const move = (status: string, message: string, reason = "") => commit({ method: "PUT", path: `/sales/quotes/${q.id}/status`, body: { status, reason }, message, undoable: false });
  return (
    <>
      <PageHead icon="quote" title={q.number} actions={<Pill {...statusOf(q)} />}><Link className="link" href="/sistema/cotizaciones">Todas las cotizaciones</Link></PageHead>
      <div className="row no-print">
        <button type="button" className="btn" onClick={() => window.print()}>Imprimir o guardar en PDF</button>
        {!sells ? null : q.status === "borrador" ? <>
          <button type="button" className="btn" onClick={() => setOpen("edit")}>Corregir</button>
          <button type="button" className="btn primary" onClick={() => void move("enviada", `${q.number} queda esperando respuesta.`)}>Marcar como enviada</button>
        </> : q.status === "enviada" ? <>
          <button type="button" className="btn primary" disabled={q.expired} onClick={() => void move("aceptada", `${q.number} aceptada. Planificación ya puede registrar el pedido.`)}>El cliente aceptó</button>
          <button type="button" className="btn" onClick={() => setOpen("reject")}>No aceptó</button>
          <button type="button" className="btn quiet" onClick={() => void move("borrador", `${q.number} vuelve a borrador.`)}>Volver a borrador</button>
        </> : q.status === "aceptada" || q.status === "rechazada" ? <button type="button" className="btn quiet" onClick={() => void move("enviada", `${q.number} vuelve a esperar respuesta.`)}>{q.status === "aceptada" ? "Todavía no aceptó" : "Reabrir"}</button> : null}
      </div>
      {q.expired ? <div className="no-print"><Notice tone="warn" title="Pasó su fecha de vigencia"><p>Para aceptarla, devuélvela a borrador y dale otra fecha.</p></Notice></div> : null}
      {q.reason ? <p className="no-print">No se aceptó: {q.reason}</p> : null}
      {q.order ? <p className="no-print">Es el pedido {can(user, "produccion.ver") && !q.order_cancelled ? <Link className="link" href={`/sistema/programa?pedido=${encodeURIComponent(q.order)}`}>{q.order}</Link> : <b>{q.order}</b>}{q.order_cancelled ? ", que se anuló" : ""}.</p> : null}
      <article className="card quote-doc" aria-label={`Documento de ${q.number}`}>
        <div className="doc-head">
          <div><Logo on="light" /><p className="muted">Empresa ficticia. Documento de demostración.</p></div>
          <div><h2>Cotización {q.number}</h2><p>Fecha: {shortDate(q.created_on)}</p><p>Vigente hasta: {shortDate(q.valid_until)}</p></div>
        </div>
        <p>Para: <b>{q.customer}</b></p>
        <div className="table-wrap"><table className="table">
          <caption className="sr">Líneas de {q.number}</caption>
          <thead><tr><th scope="col">Producto</th><th scope="col" className="num">Cantidad</th><th scope="col" className="num">Precio unitario</th><th scope="col" className="num">Importe</th></tr></thead>
          <tbody>{q.lines.map((l, i) => <tr key={i}><th scope="row">{l.product}</th><td className="num" data-label="Cantidad">{l.quantity}</td><td className="num" data-label="Precio unitario">{money(l.unit_price)}</td><td className="num" data-label="Importe">{money(l.quantity * l.unit_price)}</td></tr>)}</tbody>
        </table></div>
        <dl className="facts totals"><div><dt>Suma</dt><dd>{money(q.subtotal)}</dd></div><div><dt>Impuesto ({q.tax_pct} %)</dt><dd>{money(q.tax)}</dd></div><div><dt>Total</dt><dd>{money(q.total)}</dd></div></dl>
        {q.delivery_days ? <p>Entrega: {q.delivery_days} días de trabajo desde la aceptación.</p> : null}
        {q.notes ? <p className="ticket-text">{q.notes}</p> : null}
      </article>
      {open === "edit" ? <QuoteEditor item={q} from={null} onClose={() => setOpen(null)} /> : null}
      {open === "reject" ? <FormDialog title={`${q.number} no se aceptó`} submit="Guardar motivo" onClose={() => setOpen(null)} fields={[{ name: "reason", label: "Por qué", max: 300, span: true }]} onSave={(v) => move("rechazada", `${q.number} cerrada sin venta.`, v.reason)} /> : null}
    </>
  );
}
