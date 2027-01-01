"use client";

import { useState, type FormEvent } from "react";

import type { OrderEdit } from "@/lib/api";
import { DAYS, dayLabel, NOW } from "@/lib/calendar";
import { plural } from "@/lib/format";
import { finishDay } from "@/lib/plan";
import { isSupervisor } from "@/lib/roles";
import type { Opp, Order, Priority } from "@/lib/types";

import { FormDialog } from "./kit";
import { useShell } from "./shell";
import { commit, usePlan } from "./store";
import { Modal } from "./ui";

type Line = { product: string; commercial: string; planned: string };

/** RN-07: corrige lo escrito en un pedido. Solo manda lo que cambió, para no pisar lo que guardó otra persona. */
export function OrderEditor({ id, onClose }: { id: string; onClose: () => void }) {
  const plan = usePlan();
  /* Se compara con lo que había al abrir: si otra persona corrige otro dato mientras tanto, se conserva. */
  const [start] = useState(() => ({ order: plan.orders.find((o) => o.id === id), opps: plan.opps.filter((o) => o.order === id) }));
  return start.order ? <Editor order={start.order} opps={start.opps} onClose={onClose} /> : null;
}

/** Anula el pedido entero. El servidor lo impide si algo ya entró a almacén. */
export function OrderCancel({ id, onClose }: { id: string; onClose: () => void }) {
  const plan = usePlan();
  /* Como al abrir: cuando se anula, el pedido ya no está en el programa. */
  const [codes] = useState(() => plan.opps.filter((o) => o.order === id).map((o) => o.id));
  return (
    <FormDialog
      title={`Anular ${id}`} submit="Anular pedido" onClose={onClose}
      intro={<p>{codes.length === 1 ? `${codes[0]} sale` : `${codes.join(", ")} salen`} del programa y se libera el material reservado. Lo trabajado y el motivo quedan en el registro de cambios. Si te equivocas, deshazlo antes de guardar otra cosa.</p>}
      fields={[{ name: "reason", label: "Por qué", max: 200, span: true }]}
      onSave={(v) => commit({ path: `/orders/${encodeURIComponent(id)}/cancellation`, body: v, message: `${id} anulado.` })}
    />
  );
}

function Editor({ order, opps, onClose }: { order: Order; opps: Opp[]; onClose: () => void }) {
  const plan = usePlan();
  const { user } = useShell();
  const today = DAYS[NOW.day].iso;
  const [quote, setQuote] = useState(order.quote);
  const [customer, setCustomer] = useState(order.customer);
  const [priority, setPriority] = useState<Priority>(order.priority);
  const [lines, setLines] = useState<Record<string, Line>>(() => Object.fromEntries(opps.map((o) => [o.id, { product: o.product, commercial: o.commercial, planned: o.planned }])));
  const [tried, setTried] = useState(false);
  const [saving, setSaving] = useState(false);
  const set = (opp: string, change: Partial<Line>) => setLines((now) => ({ ...now, [opp]: { ...now[opp], ...change } }));

  const problems = Object.fromEntries(opps.flatMap((o) => {
    const line = lines[o.id];
    const date = (field: "commercial" | "planned") =>
      !line[field] ? "Elige una fecha." : line[field] !== o[field] && line[field] < today ? "Esa fecha ya pasó." : "";
    return [[`${o.id}-product`, line.product.trim() ? "" : "Escribe el producto."], [`${o.id}-commercial`, date("commercial")], [`${o.id}-planned`, date("planned")]]
      .filter(([, text]) => text);
  }));
  const body: OrderEdit = {
    ...(quote.trim() !== order.quote && { quote: quote.trim() }),
    ...(customer.trim() !== order.customer && { customer: customer.trim() }),
    ...(priority !== order.priority && { priority }),
    lines: opps.flatMap((o) => {
      const line = lines[o.id];
      const change = {
        ...(line.product.trim() !== o.product && { product: line.product.trim() }),
        ...(line.commercial !== o.commercial && { commercial: line.commercial }),
        ...(line.planned !== o.planned && { planned: line.planned }),
      };
      return Object.keys(change).length ? [{ code: o.id, ...change }] : [];
    }),
  };
  const same = Object.keys(body).length === 1 && !body.lines!.length;
  const late = opps.filter((o) => {
    const finish = finishDay(plan.tasks, o.id);
    return finish !== null && lines[o.id].commercial && DAYS[finish].iso > lines[o.id].commercial;
  });

  const input = (o: Opp, field: keyof Line, label: string) => {
    const key = `${o.id}-${field}`;
    const problem = tried ? problems[key] : undefined;
    return (
      <div className={`field${field === "product" ? " span-2" : ""}`}>
        <label htmlFor={key}>{label}<span className="sr"> de {o.id}</span></label>
        <input
          id={key} type={field === "product" ? "text" : "date"} maxLength={200} autoComplete="off" value={lines[o.id][field]}
          onChange={(e) => set(o.id, { [field]: e.target.value })} aria-invalid={problem ? true : undefined} aria-describedby={problem ? `${key}-error` : undefined}
        />
        {problem ? <p className="error" id={`${key}-error`} role="alert">{problem}</p> : null}
      </div>
    );
  };

  return (
    <Modal title={`Corregir ${order.id}`} onClose={onClose}>
      {(close) => {
        const save = async (event: FormEvent) => {
          event.preventDefault();
          setTried(true);
          const first = Object.keys(problems)[0];
          if (first) return document.getElementById(first)?.focus();
          setSaving(true);
          const saved = await commit({ method: "PUT", path: `/orders/${encodeURIComponent(order.id)}`, body, message: `${order.id} corregido.` });
          setSaving(false);
          if (saved) close();
        };
        return (
          <form className="stack" noValidate onSubmit={save}>
            <div className="form-grid flush">
              <div className="field"><label htmlFor="oe-customer">Cliente</label><input id="oe-customer" data-focus maxLength={200} autoComplete="off" value={customer} onChange={(e) => setCustomer(e.target.value)} /></div>
              <div className="field"><label htmlFor="oe-quote">Cotización</label><input id="oe-quote" maxLength={200} autoComplete="off" value={quote} onChange={(e) => setQuote(e.target.value)} /></div>
              <div className="field"><label htmlFor="oe-priority">Prioridad</label>
                <select id="oe-priority" value={priority} disabled={!isSupervisor(user)} aria-describedby={isSupervisor(user) ? undefined : "oe-priority-hint"} onChange={(e) => setPriority(e.target.value as Priority)}><option value="normal">Normal</option><option value="alta">Alta</option></select>
                {isSupervisor(user) ? null : <p className="hint" id="oe-priority-hint">La fija supervisión.</p>}</div>
            </div>
            {opps.map((o) => (
              <fieldset key={o.id} className="line-edit">
                <legend>{o.id}, {plural(o.qty, "unidad", "unidades")}</legend>
                <div className="form-grid flush">{input(o, "product", "Producto")}{input(o, "commercial", "Fecha comercial")}{input(o, "planned", "Fecha planeada")}</div>
              </fieldset>
            ))}
            {late.length ? (
              <div className="notice bad" role="status"><div className="notice-body">{late.map((o) => <p key={o.id}>{o.id} termina el {dayLabel(finishDay(plan.tasks, o.id)!)}, después de esa fecha comercial.</p>)}</div></div>
            ) : null}
            <p className="muted">El programa no se mueve al guardar. La cantidad y el desglose no se cambian aquí, porque de ellos sale el trabajo programado.</p>
            <div className="row end"><button type="button" className="btn" onClick={close}>Cancelar</button><button className="btn primary" disabled={same || saving}>{saving ? "Guardando" : "Guardar cambios"}</button></div>
          </form>
        );
      }}
    </Modal>
  );
}
