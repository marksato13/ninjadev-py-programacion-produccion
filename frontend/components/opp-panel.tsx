"use client";

import Link from "next/link";
import { useState } from "react";

import { DAYS, dayLabel, isoLabel, NOW } from "@/lib/calendar";
import { hours, lowerFirst, plural } from "@/lib/format";
import { delivered, finishDay, isLate, openWait, oppStatus, pctOf, routeStep, slotLabel, timetable } from "@/lib/plan";
import { areaOf, FAMILIES } from "@/lib/sample";

import { commit, usePlan } from "./store";
import { Modal, Pill, Route, Swatch } from "./ui";

export function OppPanel({ id, onClose }: { id: string; onClose: () => void }) {
  const plan = usePlan();
  const [qty, setQty] = useState("");
  const [error, setError] = useState("");
  const opp = plan.opps.find((o) => o.id === id);
  if (!opp) return null;
  const order = plan.orders.find((o) => o.id === opp.order)!;
  const tasks = plan.tasks.filter((t) => t.opp === id).sort((a, b) => a.day - b.day || a.seq - b.seq);
  const slots = timetable(plan);
  const finish = finishDay(plan.tasks, id);
  const missing = opp.qty - delivered(opp);

  const register = () => {
    const value = Number(qty);
    if (!Number.isInteger(value) || value < 1 || value > missing) {
      setError(`Escribe un número entero entre 1 y ${missing}.`);
      return;
    }
    commit((p) => ({
      ...p,
      opps: p.opps.map((o) => (o.id === id ? { ...o, deliveries: [...o.deliveries, { day: NOW.day, qty: value }] } : o)),
    }), `Entrega de ${plural(value, "unidad", "unidades")} de ${id} registrada.`);
    setQty("");
    setError("");
  };

  return (
    <Modal title={id} kind="side" onClose={onClose}>
      {(close) => (
        <div className="stack">
          <div>
            <p className="lead">{opp.product}, {plural(opp.qty, "unidad", "unidades")}</p>
            <p><Swatch color={order.color} />{order.id}, prioridad {order.priority}</p>
          </div>
          <div><Pill {...oppStatus(plan, opp)} /></div>
          <section>
            <h3>{FAMILIES[opp.family].name}</h3>
            <Route opp={opp} step={routeStep(plan, opp)} />
          </section>
          <dl className="facts">
            <div><dt>Fecha comercial</dt><dd>{isoLabel(opp.commercial)}</dd></div>
            <div><dt>Fecha planeada</dt><dd>{isoLabel(opp.planned)}</dd></div>
            <div><dt>Termina según el programa</dt><dd className={isLate(opp, finish) ? "bad-text" : undefined}>{finish === null ? "Sin actividades" : dayLabel(finish)}</dd></div>
            <div><dt>Entregado a almacén</dt><dd>{delivered(opp)} de {opp.qty}</dd></div>
          </dl>
          {missing > 0 ? (
            <form className="stack tight" onSubmit={(e) => { e.preventDefault(); register(); }} noValidate>
              <div className="field">
                <label htmlFor="delivery">Registrar una entrega parcial de hoy</label>
                <div className="row nowrap">
                  <input id="delivery" inputMode="numeric" value={qty} onChange={(e) => setQty(e.target.value)} aria-invalid={error ? true : undefined} aria-describedby={error ? "delivery-error" : undefined} />
                  <button className="btn">Registrar</button>
                </div>
                {error ? <p className="error" id="delivery-error" role="alert">{error}</p> : null}
              </div>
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
                    <span>{areaOf(t.area).name}, {DAYS[t.day].short.toLowerCase()} {DAYS[t.day].date}, {slotLabel(slots.get(t.id)!, t.day)}</span>
                    <span>{hours(t.minutes)}, {plural(t.people, "persona")}, avance {pctOf(plan, t.id)} %</span>
                    {wait ? <span className="tag hold">En espera: {lowerFirst(wait.reason)}</span> : null}
                  </li>
                );
              })}
            </ul>
          </section>
          {tasks.some((t) => pctOf(plan, t.id) < 100)
            ? <Link className="btn primary" href={`/reprogramar?opp=${id}`} onClick={close}>Reprogramar {id}</Link>
            : <p className="muted">Todas sus actividades están hechas: no queda nada que reprogramar.</p>}
        </div>
      )}
    </Modal>
  );
}
