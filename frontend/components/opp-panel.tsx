"use client";

import Link from "next/link";
import { useState } from "react";

import { dayLabel, isoLabel } from "@/lib/calendar";
import { hours, lowerFirst, plural } from "@/lib/format";
import { delivered, finishDay, isLate, openWait, oppStatus, pctOf, routeStep, slotLabel, STATES } from "@/lib/plan";
import { areaOf, FAMILIES } from "@/lib/reference";
import { can, isSupervisor } from "@/lib/roles";

import { useShell } from "./shell";
import { commit, usePlan } from "./store";
import { Modal, Pill, Route, Swatch } from "./ui";

export function OppPanel({ id, onClose }: { id: string; onClose: () => void }) {
  const plan = usePlan();
  const { editOrder, cancelOrder, user } = useShell();
  const edits = can(user, "produccion.editar");
  const [qty, setQty] = useState("");
  const [error, setError] = useState("");
  const [reason, setReason] = useState("");
  const [reasonError, setReasonError] = useState("");
  const opp = plan.opps.find((o) => o.id === id);
  if (!opp) return null;
  const order = plan.orders.find((o) => o.id === opp.order)!;
  const tasks = plan.tasks.filter((t) => t.opp === id).sort((a, b) => a.day - b.day || a.seq - b.seq);
  const finish = finishDay(plan.tasks, id);
  const missing = opp.qty - delivered(opp);
  const free = Math.min(missing, Math.max(0, opp.finished - delivered(opp)));
  const beyond = Number(qty) > free && Number(qty) <= missing;
  const authorizes = isSupervisor(user);
  const stored = plan.opps.some((o) => o.order === opp.order && delivered(o) > 0);

  const register = async () => {
    const value = Number(qty);
    if (!Number.isInteger(value) || value < 1 || value > missing) {
      setError(`Escribe un número entero entre 1 y ${missing}.`);
      return;
    }
    if (beyond && !authorizes) {
      setError(`Según el avance se pueden entregar ${free}. Anota lo que falte, o pide a supervisión que lo autorice.`);
      return;
    }
    setError("");
    const why = reason.trim();
    setReasonError(beyond && !why ? "Escribe el motivo." : "");
    if (beyond && !why) return;
    const saved = await commit({
      path: `/lines/${encodeURIComponent(id)}/deliveries`, body: { quantity: value, delivered: delivered(opp), reason: beyond ? why : "" },
      message: `Entrega de ${plural(value, "unidad", "unidades")} de ${id} registrada.`,
    });
    if (saved) {
      setQty((now) => (now === qty ? "" : now));
      setReason("");
    }
  };

  return (
    <Modal title={id} kind="side" onClose={onClose}>
      {(close) => (
        <div className="stack">
          <div>
            <p className="lead">{opp.product}, {plural(opp.qty, "unidad", "unidades")}</p>
            <p><Swatch color={order.color} />{order.id}, prioridad {order.priority}{order.customer ? `, ${order.customer}` : ""}</p>
          </div>
          <div className="card-head"><Pill {...oppStatus(plan, opp)} />{edits ? <button type="button" className="btn small" onClick={() => { close(); editOrder(order.id); }}>Corregir {order.id}</button> : null}{isSupervisor(user) && !stored ? <button type="button" className="btn small" onClick={() => { close(); cancelOrder(order.id); }}>Anular {order.id}</button> : null}</div>
          <section>
            <h3>{FAMILIES[opp.family].name}</h3>
            <Route opp={opp} step={routeStep(plan, opp)} />
          </section>
          <dl className="facts">
            <div><dt>Estado</dt><dd>{STATES[opp.state]}</dd></div>
            <div><dt>Fecha comercial</dt><dd>{isoLabel(opp.commercial)}</dd></div>
            <div><dt>Fecha planeada</dt><dd>{isoLabel(opp.planned)}</dd></div>
            <div><dt>Termina según el programa</dt><dd className={isLate(opp, finish) ? "bad-text" : undefined}>{finish === null ? "Sin actividades" : dayLabel(finish)}</dd></div>
            <div><dt>Entregado a almacén</dt><dd>{delivered(opp)} de {opp.qty}</dd></div>
          </dl>
          {missing > 0 && can(user, "produccion.editar", "almacen.editar") ? (
            <form className="stack tight" onSubmit={(e) => { e.preventDefault(); void register(); }} noValidate>
              <div className="field">
                <label htmlFor="delivery">Registrar una entrega parcial de hoy</label>
                <div className="row nowrap">
                  <input id="delivery" inputMode="numeric" value={qty} onChange={(e) => setQty(e.target.value)} aria-invalid={error ? true : undefined} aria-describedby={error ? "delivery-hint delivery-error" : "delivery-hint"} />
                  <button className="btn">Registrar</button>
                </div>
                <p className="muted" id="delivery-hint">{free ? `Según el avance anotado se pueden entregar ${free}.` : "Según el avance anotado, todavía no hay unidades terminadas por entregar."}</p>
                {error ? <p className="error" id="delivery-error" role="alert">{error}</p> : null}
              </div>
              {beyond && authorizes ? (
                <div className="field">
                  <label htmlFor="delivery-reason">Motivo para entregar sin avance suficiente</label>
                  <textarea id="delivery-reason" rows={2} maxLength={200} value={reason} onChange={(e) => setReason(e.target.value)} aria-invalid={reasonError ? true : undefined} aria-describedby={reasonError ? "delivery-reason-error" : undefined} />
                  {reasonError ? <p className="error" id="delivery-reason-error" role="alert">{reasonError}</p> : null}
                </div>
              ) : null}
            </form>
          ) : null}
          <section>
            <h3>{plural(tasks.length, "actividad", "actividades")}</h3>
            <ul className="task-list">
              {tasks.map((t) => {
                const wait = openWait(plan, t.id);
                return (
                  <li key={t.id}>
                    <b>{t.name}</b>
                    <span>{areaOf(t.area).name}, {dayLabel(t.day)}, {slotLabel(t.slot, t.day)}</span>
                    <span>{hours(t.minutes)}, {plural(t.people, "persona")}, avance {pctOf(plan, t.id)} %</span>
                    {wait ? <span className="tag hold">En espera: {lowerFirst(wait.reason)}</span> : null}
                  </li>
                );
              })}
            </ul>
          </section>
          {!edits ? null : opp.state !== "entregado" && tasks.some((t) => pctOf(plan, t.id) < 100)
            ? <Link className="btn primary" href={`/sistema/reprogramar?opp=${encodeURIComponent(id)}`} onClick={close}>Reprogramar {id}</Link>
            : <p className="muted">No queda nada que reprogramar en esta O.P.P.</p>}
        </div>
      )}
    </Modal>
  );
}
