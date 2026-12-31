"use client";

import Link from "next/link";
import { useState, type FormEvent } from "react";

import { DAYS, dayLabel, isoLabel, NEXT, nextName, NOW, weekDays } from "@/lib/calendar";
import { hours, lowerFirst, plural } from "@/lib/format";
import { cell, duration, loadOf, openWait, presentIn, slotLabel, staffIn, tasksIn, type Status } from "@/lib/plan";
import { AREAS } from "@/lib/reference";
import { isSupervisor } from "@/lib/roles";
import type { Plan, Task } from "@/lib/types";

import { Icon } from "../icon";
import { useShell } from "../shell";
import { commit, usePlan } from "../store";
import { Bar, Empty, loadText, loadTone, Notice, PageHead, Pill, Segmented, Swatch } from "../ui";

function check(plan: Plan, task: Task): Status {
  const wait = openWait(plan, task.id);
  if (wait) return { tone: "hold", text: `En espera: ${lowerFirst(wait.reason)}` };
  if (task.people === 0) return { tone: "bad", text: "Sin personas" };
  if (task.people > presentIn(plan, task.area, task.day)) return { tone: "bad", text: "Más personas que las presentes" };
  if (task.slot.end > DAYS[task.day].minutes) return { tone: "warn", text: "No termina en el turno" };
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
  const [day, setDay] = useState(NEXT);
  const [area, setArea] = useState("");
  const [only, setOnly] = useState(false);
  /* En el teléfono cada área empieza plegada: su cabecera ya dice la carga y cuánto hay por revisar. */
  const [opened, setOpened] = useState<string[]>([]);
  const orders = new Map(plan.opps.map((o) => [o.id, plan.orders.find((p) => p.id === o.order)!]));
  const over = AREAS.map((a) => ({ a, load: loadOf(plan, a.id, day) })).filter((x) => x.load.over > 0);
  const groups = AREAS.filter((a) => !area || a.id === area)
    .map((a) => ({ a, tasks: tasksIn(plan.tasks, a.id, day).filter((t) => !only || check(plan, t).tone !== "ok") }))
    .filter((g) => g.tasks.length || !only);

  const setPeople = (id: string, people: number) =>
    commit({ method: "PUT", path: `/blocks/${id}/people`, body: { people }, optimistic: (p) => ({ ...p, tasks: p.tasks.map((t) => (t.id === id ? { ...t, people } : t)) }) });
  const setPresent = (of: string, people: number) =>
    commit({ method: "PUT", path: `/areas/${of}/days/${DAYS[day].iso}/present`, body: { people }, optimistic: (p) => ({ ...p, present: { ...p.present, [cell(of, day)]: people } }) });
  const setOvertime = (of: string, minutes: number) =>
    commit({ method: "PUT", path: `/areas/${of}/days/${DAYS[day].iso}/overtime`, body: { minutes }, optimistic: (p) => ({ ...p, overtime: { ...p.overtime, [cell(of, day)]: minutes } }) });

  return (
    <>
      <PageHead icon="people" title="Asignación de personas" actions={<Link className="btn primary" href="/sistema/hoja">Abrir la hoja del día</Link>}>
        Cuántas personas hace cada actividad. Los cambios se guardan al momento.
      </PageHead>

      <Segmented label="Día" value={day} onChange={setDay} options={weekDays(DAYS[NEXT].week).filter((d) => d.id >= NEXT).map((d) => ({ value: d.id, label: d.id === NEXT ? `${nextName()}, ${dayLabel(d.id)}` : dayLabel(d.id) }))} />

      {over.map(({ a, load }) => (
        <Notice key={a.id} tone="bad" title={`${a.name}: faltan ${hours(load.over)}`} actions={<Link className="btn primary" href="/sistema/reprogramar">Reprogramar</Link>}>
          <p>Repartir mejor a la gente no alcanza: hay {hours(load.load)} de trabajo y {hours(load.capacity)} de capacidad. Reprograma, o aprueba horas extra en su fila.</p>
        </Notice>
      ))}

      <section>
        <h2>Personas por área y actividad</h2>
        <div className="toolbar card">
          <div className="field"><label htmlFor="p-area">Área</label>
            <select id="p-area" value={area} onChange={(e) => setArea(e.target.value)}><option value="">Todas</option>{AREAS.map((a) => <option key={a.id} value={a.id}>{a.name}</option>)}</select></div>
          <label className="check"><input type="checkbox" checked={only} onChange={(e) => setOnly(e.target.checked)} />Solo lo que necesita atención</label>
        </div>
        {groups.length ? (
          <div className="card table-card">
            <div className="table-wrap">
              <table className="table roster" key={day}>
                <thead><tr><th scope="col">Actividad</th><th scope="col">Horario</th><th scope="col" className="num">Trabajo</th><th scope="col">Personas</th><th scope="col" className="num">Duración</th><th scope="col">Revisión</th></tr></thead>
                {groups.map(({ a, tasks }) => {
                  const key = cell(a.id, day);
                  const load = loadOf(plan, a.id, day);
                  const staff = staffIn(plan, a.id, day);
                  const open = Boolean(area) || only || opened.includes(a.id);
                  const pending = tasks.filter((t) => check(plan, t).tone !== "ok").length;
                  return (
                    <tbody key={a.id} className={open ? undefined : "folded"}>
                      <tr className="group">
                        <th scope="rowgroup" colSpan={6}>
                          <div className="group-head">
                            <h3>{a.name}</h3>
                            <div className="group-load"><Bar value={load.ratio} tone={loadTone(load)} /><span className={load.over ? "bad-text" : undefined}>{tasks.length ? loadText(load) : "Sin actividades"}, {load.over ? `faltan ${hours(load.over)}` : `${hours(Math.max(0, load.capacity - load.load))} libres`}</span></div>
                            <div className="group-field"><span>Presentes, de {staff}</span><Stepper label={`presentes en ${a.name}`} value={presentIn(plan, a.id, day)} max={staff} onChange={(n) => void setPresent(a.id, n)} /></div>
                            <div className="group-field"><span aria-hidden="true">Horas extra</span><Overtime key={plan.overtime[key] ?? 0} id={`ot-${a.id}`} name={a.name} minutes={plan.overtime[key] ?? 0} onSave={(n) => void setOvertime(a.id, n)} /></div>
                            {tasks.length && !area && !only ? (
                              <button type="button" className="btn fold-btn" aria-expanded={open} onClick={() => setOpened(open ? opened.filter((id) => id !== a.id) : [...opened, a.id])}>
                                <span>{plural(tasks.length, "actividad", "actividades")}{pending ? `, ${pending} por revisar` : ""}<span className="sr"> en {a.name}</span></span><Icon name="right" />
                              </button>
                            ) : null}
                          </div>
                        </th>
                      </tr>
                      {tasks.map((t) => {
                        const time = duration(t);
                        return (
                          <tr key={t.id}>
                            <th scope="row"><button type="button" className="link" onClick={() => openOpp(t.opp)}><Swatch color={orders.get(t.opp)!.color} />{t.opp}</button> <span className="normal">{t.name}</span></th>
                            <td data-label="Horario" className="nowrap">{t.people ? slotLabel(t.slot, day) : "Sin asignar"}</td>
                            <td data-label="Trabajo" className="num">{hours(t.minutes)}</td>
                            <td data-label="Personas"><Stepper label={`personas en ${t.name} de ${t.opp}`} value={t.people} max={staff} onChange={(n) => void setPeople(t.id, n)} /></td>
                            <td data-label="Duración" className="num">{time === null ? "Sin asignar" : hours(time)}</td>
                            <td data-label="Revisión"><Pill {...check(plan, t)} /></td>
                          </tr>
                        );
                      })}
                    </tbody>
                  );
                })}
              </table>
            </div>
          </div>
        ) : <Empty>Nada necesita atención este día.</Empty>}
        <p className="muted">Se asigna cuántas personas, no quiénes. Las horas extra se suman aparte: cubren lo que falta, no suben la capacidad normal.</p>
      </section>

      <Staff />
    </>
  );
}

/** RF-18: la plantilla cambia desde una fecha; lo anterior se queda como estaba. */
function Staff() {
  const plan = usePlan();
  const { user } = useShell();
  const today = DAYS[NOW.day].iso;
  const [area, setArea] = useState(AREAS[0].id);
  const [people, setPeople] = useState("");
  const [from, setFrom] = useState(DAYS[NEXT].iso);
  const [tried, setTried] = useState(false);
  const errors = {
    people: /^\d{1,3}$/.test(people.trim()) && Number(people) <= 500 ? "" : "Escribe un número entero, de 0 a 500.",
    from: from >= today ? "" : "Elige hoy o un día posterior.",
  };
  const name = AREAS.find((a) => a.id === area)!.name;

  const save = async (event: FormEvent) => {
    event.preventDefault();
    setTried(true);
    if (errors.people || errors.from) return document.getElementById(errors.people ? "st-people" : "st-from")?.focus();
    const count = Number(people);
    const saved = await commit({
      path: `/areas/${area}/staff`, body: { people: count, valid_from: from },
      message: `${name}: ${plural(count, "persona")} en plantilla desde el ${isoLabel(from)}.`,
    });
    if (!saved) return;
    setPeople((now) => (now === people ? "" : now));
    setTried(false);
  };

  return (
    <section>
      <h2>Plantilla</h2>
      {isSupervisor(user) ? (
        <form className="card toolbar" noValidate onSubmit={save}>
          <div className="field"><label htmlFor="st-area">Área que cambia</label>
            <select id="st-area" value={area} onChange={(e) => setArea(e.target.value)}>{AREAS.map((a) => <option key={a.id} value={a.id}>{a.name}, hoy {staffIn(plan, a.id, NOW.day)}</option>)}</select></div>
          <div className="field"><label htmlFor="st-people">Personas en plantilla</label>
            <input id="st-people" className="short" inputMode="numeric" autoComplete="off" value={people} onChange={(e) => setPeople(e.target.value)} aria-invalid={tried && errors.people ? true : undefined} aria-describedby={tried && errors.people ? "st-people-error" : undefined} />
            {tried && errors.people ? <p className="error" id="st-people-error" role="alert">{errors.people}</p> : null}</div>
          <div className="field"><label htmlFor="st-from">Desde el día</label>
            <input id="st-from" type="date" min={today} value={from} onChange={(e) => setFrom(e.target.value)} aria-invalid={tried && errors.from ? true : undefined} aria-describedby={tried && errors.from ? "st-from-error" : undefined} />
            {tried && errors.from ? <p className="error" id="st-from-error" role="alert">{errors.from}</p> : null}</div>
          <button className="btn">Cambiar la plantilla</button>
        </form>
      ) : <p className="muted">La plantilla de cada área la cambia supervisión.</p>}
      <p className="muted">Es el equipo habitual del área. Si alguien falta un solo día, cambia los presentes de ese día.</p>
    </section>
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
