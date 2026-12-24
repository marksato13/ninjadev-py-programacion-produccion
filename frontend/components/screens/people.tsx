"use client";

import Link from "next/link";
import { useState } from "react";

import { DAYS, dayLabel, TOMORROW } from "@/lib/calendar";
import { hours, lowerFirst } from "@/lib/format";
import { cell, duration, loadOf, openWait, presentIn, slotLabel, tasksIn, timetable, type Slot, type Status } from "@/lib/plan";
import { AREAS } from "@/lib/sample";
import type { Plan, Task } from "@/lib/types";

import { Icon } from "../icon";
import { useShell } from "../shell";
import { commit, usePlan } from "../store";
import { Bar, Empty, loadText, loadTone, Notice, PageHead, Pill, Segmented, Swatch } from "../ui";

function check(plan: Plan, task: Task, slot: Slot): Status {
  const wait = openWait(plan, task.id);
  if (wait) return { tone: "hold", text: `En espera: ${lowerFirst(wait.reason)}` };
  if (task.people === 0) return { tone: "bad", text: "Sin personas" };
  if (task.people > presentIn(plan, task.area, task.day)) return { tone: "bad", text: "Más personas que las presentes" };
  if (slot.end > DAYS[task.day].minutes) return { tone: "warn", text: "No termina en el turno" };
  if (task.perBatch && task.people > 1) return { tone: "warn", text: "Por lote: no se acorta" };
  return { tone: "ok", text: "Entra en el turno" };
}

/** Escribir horas extra deja el texto tal cual hasta que sea un número válido. */
function Overtime({ id, name, minutes, onSave }: { id: string; name: string; minutes: number; onSave: (minutes: number) => void }) {
  const [text, setText] = useState(String(minutes / 60).replace(".", ","));
  const value = Number(text.replace(",", ".") || "0");
  const valid = Number.isFinite(value) && value >= 0 && value <= 24;
  return (
    <div className="field">
      <label htmlFor={id} className="sr">Horas extra en {name}</label>
      <input
        id={id} className="short" inputMode="decimal" value={text} aria-invalid={!valid || undefined} aria-describedby={valid ? undefined : `${id}-e`}
        onChange={(e) => setText(e.target.value)}
        onBlur={() => { if (valid && Math.round(value * 60) !== minutes) onSave(Math.round(value * 60)); }}
      />
      {valid ? null : <p className="error" id={`${id}-e`} role="alert">Entre 0 y 24.</p>}
    </div>
  );
}

export function People() {
  const plan = usePlan();
  const { openOpp } = useShell();
  const [day, setDay] = useState(TOMORROW);
  const [area, setArea] = useState("");
  const [only, setOnly] = useState(false);
  const slots = timetable(plan);
  const orders = new Map(plan.opps.map((o) => [o.id, plan.orders.find((p) => p.id === o.order)!]));
  const over = AREAS.map((a) => ({ a, load: loadOf(plan, a.id, day) })).filter((x) => x.load.over > 0);
  const groups = AREAS.filter((a) => !area || a.id === area)
    .map((a) => ({ a, tasks: tasksIn(plan.tasks, a.id, day).filter((t) => !only || check(plan, t, slots.get(t.id)!).tone !== "ok") }))
    .filter((g) => g.tasks.length);

  const setPeople = (id: string, people: number) =>
    commit((p) => ({ ...p, tasks: p.tasks.map((t) => (t.id === id ? { ...t, people } : t)) }));
  const setPresent = (key: string, present: number) => commit((p) => ({ ...p, present: { ...p.present, [key]: present } }));

  return (
    <>
      <PageHead icon="people" title="Asignación de personas" actions={<Link className="btn primary" href="/hoja">Abrir la hoja del día</Link>}>
        Cuántas personas hace cada actividad. Los cambios se guardan al momento.
      </PageHead>

      <Segmented label="Día" value={day} onChange={setDay} options={DAYS.slice(TOMORROW, 6).map((d) => ({ value: d.id, label: d.id === TOMORROW ? `Mañana, ${dayLabel(d.id)}` : dayLabel(d.id) }))} />

      {over.map(({ a, load }) => (
        <Notice key={a.id} tone="bad" title={`${a.name}: faltan ${hours(load.over)}`} actions={<Link className="btn primary" href="/reprogramar">Reprogramar</Link>}>
          <p>Repartir mejor a la gente no alcanza: hay {hours(load.load)} de trabajo y {hours(load.capacity)} de capacidad. Reprograma, o aprueba horas extra en la tabla de abajo.</p>
        </Notice>
      ))}

      <section>
        <h2>Capacidad por área</h2>
        <div className="card table-card">
          <div className="table-wrap">
            <table className="table" key={day}>
              <thead><tr><th scope="col">Área</th><th scope="col">Presentes</th><th scope="col">Carga</th><th scope="col" className="num">Horas libres</th><th scope="col">Horas extra</th></tr></thead>
              <tbody>
                {AREAS.map((a) => {
                  const key = cell(a.id, day);
                  const load = loadOf(plan, a.id, day);
                  const present = presentIn(plan, a.id, day);
                  return (
                    <tr key={a.id}>
                      <th scope="row">{a.name}</th>
                      <td data-label="Presentes">
                        <Stepper label={`presentes en ${a.name}`} value={present} max={a.people} onChange={(n) => setPresent(key, n)} />
                        <small>de {a.people}</small>
                      </td>
                      <td data-label="Carga"><span className="bar-text"><Bar value={load.ratio} tone={loadTone(load)} />{loadText(load)}</span></td>
                      <td data-label="Horas libres" className={`num${load.over ? " bad-text" : ""}`}>{load.over ? `Faltan ${hours(load.over)}` : hours(Math.max(0, load.capacity - load.load))}</td>
                      <td data-label="Horas extra"><Overtime key={plan.overtime[key] ?? 0} id={`ot-${a.id}`} name={a.name} minutes={plan.overtime[key] ?? 0} onSave={(n) => commit((p) => ({ ...p, overtime: { ...p.overtime, [key]: n } }))} /></td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </div>
        </div>
        <p className="muted">Las horas extra se suman aparte: cubren lo que falta, no suben la capacidad normal.</p>
      </section>

      <section>
        <h2>Personas por actividad</h2>
        <div className="toolbar card">
          <div className="field"><label htmlFor="p-area">Área</label>
            <select id="p-area" value={area} onChange={(e) => setArea(e.target.value)}><option value="">Todas</option>{AREAS.map((a) => <option key={a.id} value={a.id}>{a.name}</option>)}</select></div>
          <label className="check"><input type="checkbox" checked={only} onChange={(e) => setOnly(e.target.checked)} />Solo lo que necesita atención</label>
        </div>
        {groups.length ? null : <Empty>{only ? "Nada necesita atención este día." : "Este día no hay actividades en esta área."}</Empty>}
        {groups.map(({ a, tasks }) => (
          <section key={a.id} className="card table-card" aria-labelledby={`g-${a.id}`}>
            <h3 id={`g-${a.id}`}>{a.name}</h3>
            <div className="table-wrap">
              <table className="table">
                <thead><tr><th scope="col">Actividad</th><th scope="col">Horario</th><th scope="col" className="num">Trabajo</th><th scope="col">Personas</th><th scope="col" className="num">Duración</th><th scope="col">Revisión</th></tr></thead>
                <tbody>
                  {tasks.map((t) => {
                    const time = duration(t);
                    return (
                      <tr key={t.id}>
                        <th scope="row"><button type="button" className="link" onClick={() => openOpp(t.opp)}><Swatch color={orders.get(t.opp)!.color} />{t.opp}</button> <span className="normal">{t.name}</span></th>
                        <td data-label="Horario" className="nowrap">{t.people ? slotLabel(slots.get(t.id)!, day) : "Sin asignar"}</td>
                        <td data-label="Trabajo" className="num">{hours(t.minutes)}</td>
                        <td data-label="Personas"><Stepper label={`personas en ${t.name} de ${t.opp}`} value={t.people} max={a.people} onChange={(n) => setPeople(t.id, n)} /></td>
                        <td data-label="Duración" className="num">{time === null ? "Sin asignar" : hours(time)}</td>
                        <td data-label="Revisión"><Pill {...check(plan, t, slots.get(t.id)!)} /></td>
                      </tr>
                    );
                  })}
                </tbody>
              </table>
            </div>
          </section>
        ))}
        <p className="muted">Se asigna cuántas personas, no quiénes.</p>
      </section>
    </>
  );
}

function Stepper({ label, value, max, onChange }: { label: string; value: number; max: number; onChange: (n: number) => void }) {
  return (
    <span className="stepper" role="group" aria-label={label[0].toUpperCase() + label.slice(1)}>
      <button type="button" aria-label={`Quitar: ${label}`} disabled={value <= 0} onClick={() => onChange(value - 1)}><Icon name="minus" /></button>
      <output aria-live="polite">{value}</output>
      <button type="button" aria-label={`Añadir: ${label}`} disabled={value >= max} onClick={() => onChange(value + 1)}><Icon name="plus" /></button>
    </span>
  );
}
