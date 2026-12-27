"use client";

import { useState } from "react";

import { toSimulations, type Mode, type Simulation } from "@/lib/api";
import { DAYS, dayLabel, hhmm, isoLabel, NEXT, nextName, NOW, shiftHours } from "@/lib/calendar";
import { hours, lowerFirst, plural } from "@/lib/format";
import { loadOf, oppStatus, openWait, overloads, pctOf, tasksIn } from "@/lib/plan";
import { areaOf, AREAS, reasonId, SETTINGS, WAIT_REASONS } from "@/lib/reference";
import { isSupervisor } from "@/lib/roles";
import type { AreaId, Plan } from "@/lib/types";

import { useShell } from "../shell";
import { commit, usePlan, usePreview } from "../store";
import { Bar, Empty, Fold, Ghost, loadText, loadTone, Modal, Notice, PageHead, Pill, Segmented, Swatch } from "../ui";

const MODES: { value: Mode; title: string; text: string }[] = [
  { value: "primero", title: "Ponerlo primero", text: "Pasa delante en cada área. Los demás ceden sitio, sin horas extra." },
  { value: "extra", title: "Ponerlo primero, con horas extra", text: "Las horas extra evitan que los demás se corran." },
  { value: "fecha", title: "Correr su fecha", text: "No le quita sitio a nadie. Lo que no cabe pasa a los días siguientes." },
];

export function Reschedule({ initialOpp, waits }: { initialOpp?: string; waits: boolean }) {
  const [tab, setTab] = useState<"cambio" | "esperas">(waits ? "esperas" : "cambio");
  return (
    <>
      <PageHead icon="shift" title="Reprogramar">Prueba un cambio, mira a quién afecta y confirma. Hasta entonces nada se mueve.</PageHead>
      <Segmented label="Qué quieres hacer" value={tab} onChange={setTab} options={[{ value: "cambio", label: "Urgente o cambio de fecha" }, { value: "esperas", label: "Actividades en espera" }]} />
      {tab === "cambio" ? <ChangePlan initialOpp={initialOpp} /> : <Waits />}
    </>
  );
}

function ChangePlan({ initialOpp }: { initialOpp?: string }) {
  const plan = usePlan();
  const { user } = useShell();
  const open = plan.opps.filter((o) => o.state !== "entregado" && plan.tasks.some((t) => t.opp === o.id && pctOf(plan, t.id) < 100));
  const problem = overloads(plan)[0];
  const suggested = problem && plan.orders.filter((o) => o.priority === "alta").flatMap((o) => plan.opps.filter((x) => x.order === o.id))
    .find((o) => plan.tasks.some((t) => t.opp === o.id && t.area === problem.area && t.day === problem.day));

  const [chosen, setOpp] = useState(initialOpp ?? suggested?.id ?? open[0]?.id ?? "");
  const [day, setDay] = useState(NEXT);
  const [clock, setClock] = useState(shiftHours(NEXT)[0]);
  const [cap, setCap] = useState(SETTINGS.overtimePerPerson);
  const [mode, setMode] = useState<Mode>("primero");
  const [reason, setReason] = useState("");
  const [tried, setTried] = useState(false);
  const [confirming, setConfirming] = useState(false);
  const opp = open.find((o) => o.id === chosen) ?? open[0];

  const asked = opp ? { line: opp.id, day: DAYS[day].iso, clock, overtime_per_person: cap } : null;
  const { data, pending, error } = usePreview("/reschedule/preview", asked, (api) => ({ ...toSimulations(api, plan, DAYS), plan }));

  if (!opp) return <Empty>No queda ninguna O.P.P. abierta que reprogramar.</Empty>;
  const sim = data?.sims[mode];
  /* El resultado se lee con el programa del que salió: en el de ahora puede faltar una O.P.P. */
  const base = data?.plan ?? plan;
  const lateNow = (s: Simulation) => s.finishes.filter((f) => f.late);
  const own = sim?.finishes.find((f) => f.opp === opp.id);
  const nothing = sim?.changes.length === 0;
  const waiting = error ? "Sin calcular" : "Calculando";
  const allowed = mode === "fecha" || isSupervisor(user);

  const confirm = async () => {
    /* La versión es la que se estaba mirando: si alguien cambió el programa, el servidor lo dice y no guarda. */
    const saved = await commit({
      path: "/reschedule", body: { ...asked, mode, reason: reason.trim(), version: data?.version },
      message: `Programa actualizado. Rige desde el ${dayLabel(day)} a las ${hhmm(clock)}.`,
    });
    if (!saved) return;
    setReason((now) => (now === reason ? "" : now));
    setTried(false);
  };

  return (
    <div className="stack wide-gap">
      {problem ? (
        <Notice tone="bad" title={`${areaOf(problem.area).name} no alcanza el ${dayLabel(problem.day)}`}>
          <p>Faltan {hours(problem.load.over)}. Elige qué O.P.P. mover y compara las tres salidas.</p>
        </Notice>
      ) : null}

      {initialOpp && chosen === initialOpp && opp.id !== initialOpp ? (
        <Notice tone="idle"><p>{plan.opps.some((o) => o.id === initialOpp) ? `${initialOpp} ya está terminada y no se puede reprogramar.` : `${initialOpp} no existe.`} Se muestra {opp.id}.</p></Notice>
      ) : null}

      <section className="card">
        <h2>Qué cambia</h2>
        <div className="form-grid">
          <div className="field span-2"><label htmlFor="r-opp">O.P.P.</label>
            <select id="r-opp" value={opp.id} onChange={(e) => setOpp(e.target.value)}>{open.map((o) => <option key={o.id} value={o.id}>{o.id}, {o.product}, {o.order}</option>)}</select>
            <p className="hint">Fecha comercial: {isoLabel(opp.commercial)}. Hoy está: {lowerFirst(oppStatus(plan, opp).text)}.</p></div>
          <div className="field"><label htmlFor="r-day">Rige desde el día</label>
            <select id="r-day" value={day} onChange={(e) => {
              const next = Number(e.target.value);
              setDay(next);
              if (!shiftHours(next).includes(clock)) setClock(shiftHours(next)[0]);
            }}>{DAYS.slice(NEXT).filter((d) => d.minutes).map((d) => <option key={d.id} value={d.id}>{d.id === NEXT ? `${nextName()}, ` : ""}{dayLabel(d.id)}</option>)}</select>
            <p className="hint">La hoja de hoy no se toca.</p></div>
          <div className="field"><label htmlFor="r-clock">Desde la hora</label>
            <select id="r-clock" value={clock} onChange={(e) => setClock(Number(e.target.value))}>{shiftHours(day).map((c) => <option key={c} value={c}>{hhmm(c)}</option>)}</select></div>
          <div className="field span-2"><label htmlFor="r-reason">Motivo</label>
            <input id="r-reason" value={reason} onChange={(e) => setReason(e.target.value)} aria-invalid={tried && !reason.trim() ? true : undefined} aria-describedby={tried && !reason.trim() ? "r-reason-error" : undefined} placeholder="El cliente pidió la entrega en su fecha" />
            {tried && !reason.trim() ? <p className="error" id="r-reason-error" role="alert">Escribe el motivo: queda en el registro de cambios.</p> : null}</div>
          <div className="field"><label htmlFor="r-cap">Tope de horas extra</label>
            <select id="r-cap" value={cap} onChange={(e) => setCap(Number(e.target.value))}>{[...new Set([60, 90, 120, 150, 180, SETTINGS.overtimePerPerson])].sort((a, b) => a - b).map((m) => <option key={m} value={m}>{hours(m)} por persona y día</option>)}</select></div>
        </div>
      </section>

      <fieldset className="choices">
        <legend>Cómo resolverlo</legend>
        {MODES.map((m) => {
          const s = pending ? undefined : data?.sims[m.value];
          const finish = s?.finishes.find((f) => f.opp === opp.id);
          const others = !s ? [] : lateNow(s).filter((f) => f.opp !== opp.id);
          return (
            <label key={m.value} className="choice">
              <input type="radio" name="mode" checked={mode === m.value} onChange={() => setMode(m.value)} />
              <span><b>{m.title}</b><span>{m.text}</span></span>
              <dl>
                <div><dt>{opp.id} termina</dt><dd className={finish?.late ? "bad-text" : undefined}>{finish ? `${dayLabel(finish.after)}${finish.late ? ", tarde" : ", a tiempo"}` : s ? "Sin fecha" : waiting}</dd></div>
                <div><dt>Horas extra nuevas</dt><dd>{s ? hours(s.addedOvertime) : waiting}</dd></div>
                <div><dt>Otras que no llegan</dt><dd className={others.length ? "bad-text" : undefined}>{others.length ? others.map((f) => f.opp).join(", ") : s ? "Ninguna" : waiting}</dd></div>
              </dl>
            </label>
          );
        })}
      </fieldset>

      {error ? <Notice tone="bad" live title="No se pudo calcular el cambio"><p>{error}</p></Notice> : null}
      {!sim ? (error ? null : <Ghost />) : <>
      {sim.unplaced > 0 ? <Notice tone="bad" title="No entra en las semanas programables"><p>Quedan {hours(sim.unplaced)} sin sitio. Prueba otra salida o un tope mayor de horas extra.</p></Notice> : null}

      <section className="stack result" aria-busy={pending}>
        <h2>Resultado</h2>
        <p>
          Se reparten {hours(sim.pending)} pendientes desde el {dayLabel(day)} a las {hhmm(clock)}. {plural(sim.kept, "actividad", "actividades")} con trabajo hecho, anterior o en espera se {sim.kept === 1 ? "queda" : "quedan"} donde {sim.kept === 1 ? "está" : "están"}.
          {own ? ` ${opp.id} ${own.before === own.after ? "sigue terminando" : "pasa a terminar"} el ${dayLabel(own.after)}.` : ""}
        </p>
        {nothing ? <Empty>Con esta salida el programa queda igual.</Empty> : <>
          <Fold label="Antes y después, por día"><Compare plan={base} after={{ ...base, tasks: sim.tasks, overtime: sim.overtime }} sim={sim} from={day} /></Fold>
          <div className="split-2">
            <Fold label={`Qué se mueve (${sim.changes.length})`}><section className="card table-card">
              <h3>Qué se mueve ({sim.changes.length})</h3>
              <div className="table-wrap"><table className="table dense">
                <thead><tr><th scope="col">Actividad</th><th scope="col">Área</th><th scope="col">Antes</th><th scope="col">Después</th></tr></thead>
                <tbody>
                  {sim.changes.map((c) => (
                    <tr key={c.task.id}>
                      <th scope="row"><Swatch color={base.orders.find((o) => o.id === base.opps.find((x) => x.id === c.task.opp)!.order)!.color} />{c.task.opp} <span className="normal">{c.task.name}</span></th>
                      <td data-label="Área">{areaOf(c.task.area).name}</td>
                      <td data-label="Antes" className="nowrap">{dayLabel(c.from)}{c.overdue ? <small>Atrasada</small> : null}</td>
                      <td data-label="Después">{c.to.map((p) => `${dayLabel(p.day)}${c.to.length > 1 ? ` (${hours(p.minutes)})` : ""}`).join(", ") || "Sin sitio"}{c.overdue ? <small>Solo lo que falta</small> : null}</td>
                    </tr>
                  ))}
                </tbody>
              </table></div>
            </section></Fold>
            <section className="card">
              <h3>Efecto en las entregas</h3>
              <ul className="due">
                {sim.finishes.map((f) => (
                  <li key={f.opp} className="due-row"><span><b>{f.opp}</b><small>{f.before === f.after ? `Termina el ${dayLabel(f.after)}, como antes` : `Del ${dayLabel(f.before)} al ${dayLabel(f.after)}`}. Fecha comercial: {isoLabel(base.opps.find((o) => o.id === f.opp)!.commercial)}</small></span>
                    <Pill tone={f.late ? "bad" : "ok"} text={f.late ? "No llega a su fecha" : "A tiempo"} /></li>
                ))}
              </ul>
              {sim.finishes.length === 1 ? <p className="muted">Las demás O.P.P. terminan el mismo día que antes.</p> : null}
            </section>
          </div>
        </>}
      </section>

      <div className="confirm-bar">
        <p>{!allowed ? "Poner una O.P.P. primero le da prioridad alta, y eso lo confirma supervisión. Puedes correr su fecha." : pending ? "Calculando el cambio." : nothing ? "No hay cambios que confirmar." : `${plural(sim.changes.length, "actividad se mueve", "actividades se mueven")}${sim.addedOvertime ? `, con ${hours(sim.addedOvertime)} extra` : ""}.`}</p>
        <button type="button" className="btn primary" disabled={!allowed || nothing || pending || sim.unplaced > 0} onClick={() => {
          if (reason.trim()) return setConfirming(true);
          setTried(true);
          document.getElementById("r-reason")?.focus();
        }}>Confirmar los cambios</button>
      </div>
      </>}

      {plan.log.length ? (
        <section className="card"><h2>Registro de cambios</h2>
          <ul className="log">{plan.log.map((l) => <li key={l.id}><b>{l.who}</b> {l.text}{l.reason ? <small>Motivo: {l.reason}</small> : null}</li>)}</ul></section>
      ) : null}

      {confirming && sim ? (
        <Modal title="¿Confirmar los cambios?" onClose={() => setConfirming(false)}>
          {(close) => (
            <div className="stack">
              <p>{plural(sim.changes.length, "actividad se mueve", "actividades se mueven")} desde el {dayLabel(day)} a las {hhmm(clock)}{sim.addedOvertime ? `, con ${hours(sim.addedOvertime)} extra` : ""}.</p>
              {lateNow(sim).length ? <Notice tone="bad"><p>No llegan a su fecha comercial: {lateNow(sim).map((f) => f.opp).join(", ")}.</p></Notice> : <p>Ninguna de las O.P.P. afectadas pasa de su fecha comercial.</p>}
              <div className="row end"><button type="button" className="btn" onClick={close}>Volver</button><button type="button" className="btn primary" onClick={() => { close(); void confirm(); }}>Confirmar los cambios</button></div>
            </div>
          )}
        </Modal>
      ) : null}
    </div>
  );
}

function Compare({ plan, after, sim, from }: { plan: Plan; after: Plan; sim: Simulation; from: number }) {
  const touched = AREAS.filter((a) => sim.changes.some((c) => c.task.area === a.id));
  const peak = (id: AreaId) => Math.max(...DAYS.map((d) => loadOf(plan, id, d.id).ratio));
  const [picked, setPicked] = useState<AreaId | null>(null);
  const area = touched.find((a) => a.id === picked)?.id ?? touched.toSorted((a, b) => peak(b.id) - peak(a.id))[0].id;
  const first = Math.min(from, DAYS.length - 4);
  const days = DAYS.slice(first, first + 4);
  /* Por actividad y día: lo que queda de una actividad a medias llega con otro identificador. */
  const original = new Set(plan.tasks.map((t) => `${t.root}|${t.day}`));

  const side = (title: string, source: Plan, day: number) => {
    const load = loadOf(source, area, day);
    const list = tasksIn(source.tasks, area, day);
    return (
      <div className={`compare-side${load.over > 0 ? " over" : ""}`}>
        <h4>{title}</h4>
        {list.length ? (
          <ul>
            {list.map((t) => (
              <li key={t.id} className={original.has(`${t.root}|${day}`) ? undefined : "moved"}><b>{t.opp}</b> {t.name}<span>{hours(t.minutes)}</span></li>
            ))}
          </ul>
        ) : <p className="muted">Libre</p>}
        <p className={`compare-load${load.over > 0 ? " bad-text" : ""}`}><span>{loadText(load)}</span><span>{hours(load.load)} de {hours(load.capacity)}{load.overtime ? ` y ${hours(load.overtime)} extra` : ""}</span></p>
        <Bar value={load.ratio} tone={loadTone(load)} />
      </div>
    );
  };

  return (
    <div className="stack">
      <Segmented label="Área que se compara" value={area} onChange={setPicked} options={touched.map((a) => ({ value: a.id, label: a.name }))} />
      <div className="card compare">
        <div className="compare-days">
          {days.map((d) => (
            <section key={d.id} className={[plan, after].some((p) => tasksIn(p.tasks, area, d.id).length) ? undefined : "idle"}>
              <h3>{dayLabel(d.id)}</h3>
              {side("Antes", plan, d.id)}
              {side("Después", after, d.id)}
            </section>
          ))}
        </div>
      </div>
      <p className="muted">Con borde discontinuo, lo que cambia de día.</p>
    </div>
  );
}

function Waits() {
  const plan = usePlan();
  const candidates = plan.tasks.filter((t) => t.day >= NOW.day && pctOf(plan, t.id) < 100 && !openWait(plan, t.id));
  const [taskId, setTask] = useState("");
  const [reason, setReason] = useState("");
  const [detail, setDetail] = useState("");
  const [until, setUntil] = useState(DAYS[NEXT].iso);
  const [tried, setTried] = useState(false);
  const needsDetail = WAIT_REASONS.some((r) => r.name === reason && r.needsDetail);
  const errors = {
    task: taskId ? "" : "Elige la actividad.",
    reason: reason ? "" : "Elige el motivo.",
    detail: needsDetail && !detail.trim() ? "Explica el motivo." : "",
  };
  const open = plan.waits.filter((w) => w.closed === null);
  const closed = plan.waits.filter((w) => w.closed !== null);
  const taskOf = (id: string) => plan.tasks.find((t) => t.id === id);

  const save = async () => {
    if (errors.task || errors.reason || errors.detail) {
      setTried(true);
      const first = errors.task ? "w-task" : errors.reason ? "w-reason" : "w-detail";
      document.getElementById(first)?.focus();
      return;
    }
    const task = taskOf(taskId)!;
    const saved = await commit({
      path: "/waits", body: { block: Number(taskId), reason: reasonId(reason), detail: detail.trim(), expected: until },
      message: `${task.opp}, ${task.name}: en espera.`,
    });
    if (!saved) return;
    /* Si mientras se guardaba ya se eligió otra actividad, esa se queda. */
    setTask((now) => (now === taskId ? "" : now));
    setReason((now) => (now === reason ? "" : now));
    setDetail((now) => (now === detail ? "" : now));
    setTried(false);
  };
  const props = (id: string, text: string) => ({ id, "aria-invalid": tried && text ? true : undefined, "aria-describedby": tried && text ? `${id}-error` : undefined });
  const error = (id: string, text: string) => (tried && text ? <p className="error" id={`${id}-error`}>{text}</p> : null);

  return (
    <div className="split-2">
      <form className="card stack" noValidate onSubmit={(e) => { e.preventDefault(); void save(); }}>
        <h2>Poner en espera</h2>
        <div className="field"><label htmlFor="w-task">Actividad</label>
          <select {...props("w-task", errors.task)} value={taskId} onChange={(e) => setTask(e.target.value)}><option value="">Elige una actividad</option>
            {AREAS.map((a) => <optgroup key={a.id} label={a.name}>{candidates.filter((t) => t.area === a.id).map((t) => <option key={t.id} value={t.id}>{t.opp}, {t.name}, {dayLabel(t.day)}</option>)}</optgroup>)}</select>{error("w-task", errors.task)}</div>
        <div className="field"><label htmlFor="w-reason">Motivo</label>
          <select {...props("w-reason", errors.reason)} value={reason} onChange={(e) => setReason(e.target.value)}><option value="">Elige un motivo</option>{WAIT_REASONS.map((r) => <option key={r.id}>{r.name}</option>)}</select>{error("w-reason", errors.reason)}</div>
        <div className="field"><label htmlFor="w-detail">Detalle{needsDetail ? "" : " (opcional)"}</label><input {...props("w-detail", errors.detail)} value={detail} onChange={(e) => setDetail(e.target.value)} />{error("w-detail", errors.detail)}</div>
        <div className="field"><label htmlFor="w-until">Se resolvería el</label><select id="w-until" value={until} onChange={(e) => setUntil(e.target.value)}>{DAYS.slice(NOW.day).map((d) => <option key={d.id} value={d.iso}>{dayLabel(d.id)}</option>)}</select></div>
        <p className="muted">Mientras espera, conserva su día y no se adelanta otra cosa sola. Para ocupar ese hueco, reprograma.</p>
        <button className="btn primary">Poner en espera</button>
      </form>
      <section className="card">
        <h2>En espera ahora ({open.length})</h2>
        {open.length ? (
          <ul className="waits">
            {open.map((w) => {
              const task = taskOf(w.task);
              return (
                <li key={w.id}><div><b>{task ? `${task.opp}, ${task.name}` : "Actividad retirada"}</b><p>{w.reason}{w.detail ? `: ${lowerFirst(w.detail)}` : ""}</p><small>{task ? `${areaOf(task.area).name}. ` : ""}Se resolvería el {isoLabel(w.until)}</small></div>
                  <button type="button" className="btn" onClick={() => void commit({ path: `/waits/${w.id}/close`, message: "Espera cerrada. La actividad vuelve a contar en el programa." })}>Cerrar<span className="sr"> la espera de {task?.opp}</span></button></li>
              );
            })}
          </ul>
        ) : <Empty>Ninguna actividad está en espera.</Empty>}
        {closed.length ? <><h3>Resueltas</h3><ul className="log">{closed.map((w) => <li key={w.id}><b>{taskOf(w.task)?.opp}</b> {w.reason}<small>Cerrada el {isoLabel(w.closed!)}{w.lost ? `, ${hours(w.lost)} de turno perdidas` : ""}</small></li>)}</ul></> : null}
      </section>
    </div>
  );
}
