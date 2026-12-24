import { clockAt, DAYS, inThisWeek, NOW, workedUntil, type Moment } from "./calendar.ts";
import { AREAS, FAMILIES, SETTINGS } from "./reference.ts";
import type { Against, AreaId, Measure, Opp, OppState, Plan, Slot, Task } from "./types.ts";

export const cell = (area: AreaId, day: number) => `${area}-${day}`;
const sum = <T>(list: T[], value: (item: T) => number) => list.reduce((total, item) => total + value(item), 0);

/* ---------- Capacidad y carga ---------- */

export const staffIn = (plan: Plan, area: AreaId, day: number) => plan.staff[cell(area, day)] ?? 0;
export const presentIn = (plan: Plan, area: AreaId, day: number) => plan.present[cell(area, day)] ?? staffIn(plan, area, day);
export const capacity = (plan: Plan, area: AreaId, day: number) => presentIn(plan, area, day) * DAYS[day].minutes;
export const tasksIn = (tasks: Task[], area: AreaId, day: number) => tasks.filter((t) => t.area === area && t.day === day);

export type Load = { load: number; capacity: number; overtime: number; ratio: number; over: number };

/** Las horas extra se cuentan aparte: cubren el exceso, no suben la capacidad (RN-09). */
export function loadOf(plan: Plan, area: AreaId, day: number, tasks = plan.tasks, overtime = plan.overtime): Load {
  const load = sum(tasksIn(tasks, area, day), (t) => t.minutes);
  const available = capacity(plan, area, day);
  const extra = overtime[cell(area, day)] ?? 0;
  return {
    load, capacity: available, overtime: extra,
    ratio: available ? load / available : load ? Infinity : 0,
    over: Math.max(0, load - available - extra),
  };
}

export function overloads(plan: Plan, from = NOW.day): { area: AreaId; day: number; load: Load }[] {
  return DAYS.slice(from).flatMap(({ id: day }) =>
    AREAS.map((area) => ({ area: area.id, day, load: loadOf(plan, area.id, day) })).filter((x) => x.load.over > 0),
  );
}

/** Duración en minutos de reloj; se redondea hacia arriba una sola vez. Null si no hay nadie asignado. */
export function duration(task: Pick<Task, "minutes" | "people" | "perBatch">): number | null {
  if (task.people < 1) return null;
  return task.perBatch ? task.minutes : Math.ceil(task.minutes / task.people);
}

/* ---------- Horario dentro del día ---------- */

export function slotLabel(slot: Slot, day: number): string {
  if (slot.start >= DAYS[day].minutes) return "Fuera del turno";
  const start = clockAt(slot.start, day, true);
  return slot.end > DAYS[day].minutes ? `Desde ${start}, no termina` : `${start} a ${clockAt(slot.end, day)}`;
}

/** Parte de la actividad que debía estar hecha en un momento. */
export function plannedShare(slot: Slot, day: number, at: Moment): number {
  if (day !== at.day) return day < at.day ? 1 : 0;
  const now = workedUntil(at.day, at.clock);
  if (now >= slot.end) return 1;
  return now <= slot.start ? 0 : (now - slot.start) / (slot.end - slot.start);
}

/* ---------- Avance ---------- */

export const pctOf = (plan: Plan, task: string) => plan.progress[task]?.pct ?? 0;
export const openWait = (plan: Plan, task: string) => plan.waits.find((w) => w.task === task && w.closed === null);

export function earned(plan: Plan, task: Task, measure: Measure = SETTINGS.measure): number {
  if (measure === "avance") return (task.minutes * pctOf(plan, task.id)) / 100;
  /* Los minutos reales son de reloj, como los imprime la hoja; el trabajo se cuenta por persona (RN-01). */
  const people = task.perBatch ? 1 : Math.max(1, task.people);
  return Math.min(task.minutes, (plan.progress[task.id]?.minutes ?? 0) * people);
}

export type Score = { total: number; planned: number; earned: number; spi: number | null; done: number; due: number };

export function score(plan: Plan, filter: (t: Task) => boolean, against: Against = SETTINGS.against, measure: Measure = SETTINGS.measure, at = NOW): Score {
  const reference = (against === "original" ? plan.baseline : plan.tasks).filter(filter);
  const total = sum(reference, (t) => t.minutes);
  const planned = sum(reference, (t) => t.minutes * plannedShare(t.slot, t.day, at));
  const won = sum(plan.tasks.filter(filter), (t) => earned(plan, t, measure));
  return { total, planned, earned: won, spi: planned ? won / planned : null, done: total ? won / total : 0, due: total ? planned / total : 0 };
}

/** Debían haber terminado y no están al 100 %, de la más antigua a la más nueva. */
export function overdue(plan: Plan, at = NOW): { task: Task; end: number }[] {
  const gone = new Set(plan.opps.filter((o) => o.state === "entregado").map((o) => o.id));
  return plan.tasks
    .filter((t) => pctOf(plan, t.id) < 100 && !gone.has(t.opp) && plannedShare(t.slot, t.day, at) === 1)
    .map((task) => ({ task, end: task.slot.end }))
    .sort((a, b) => a.task.day - b.task.day || a.end - b.end);
}

/* ---------- Estado de una O.P.P. ---------- */

export type Tone = "ok" | "warn" | "bad" | "idle" | "hold";
export type Status = { tone: Tone; text: string };

export const delivered = (opp: Opp) => sum(opp.deliveries, (d) => d.qty);
export const finishDay = (tasks: Task[], opp: string) => {
  const days = tasks.filter((t) => t.opp === opp).map((t) => t.day);
  return days.length ? Math.max(...days) : null;
};
export const isLate = (opp: Opp, finish: number | null) => finish !== null && DAYS[finish].iso > opp.commercial;

/** RN-08. */
export const STATES: Record<OppState, string> = { pendiente: "Pendiente", en_proceso: "En proceso", culminado: "Culminado", entregado: "Entregado" };

/** Cómo va: el estado de la O.P.P. si ya terminó y, si no, lo primero que haya que atender. */
export function oppStatus(plan: Plan, opp: Opp): Status {
  const own = plan.tasks.filter((t) => t.opp === opp.id);
  if (opp.state === "entregado" || opp.state === "culminado") return { tone: "ok", text: STATES[opp.state] };
  if (isLate(opp, finishDay(plan.tasks, opp.id))) return { tone: "bad", text: "No llega a su fecha" };
  if (own.some((t) => openWait(plan, t.id))) return { tone: "hold", text: "En espera" };
  const spare = overloads(plan).find((o) => own.some((t) => t.area === o.area && t.day === o.day));
  if (spare) return { tone: "bad", text: "No cabe" };
  const { spi } = score(plan, (t) => t.opp === opp.id);
  return spiStatus(spi);
}

export function spiStatus(spi: number | null): Status {
  if (spi === null) return { tone: "idle", text: "Sin iniciar" };
  if (spi >= SETTINGS.onTrack) return { tone: "ok", text: "En plazo" };
  return spi >= SETTINGS.atRisk ? { tone: "warn", text: "En riesgo" } : { tone: "bad", text: "Atrasado" };
}

export const worst = (list: Status[]): Status => {
  const rank: Tone[] = ["bad", "warn", "hold", "ok", "idle"];
  return list.toSorted((a, b) => rank.indexOf(a.tone) - rank.indexOf(b.tone))[0] ?? { tone: "idle", text: "Sin iniciar" };
};

/** Paso de la ruta en que va: el área de su primera actividad sin terminar. */
export function routeStep(plan: Plan, opp: Opp): number {
  const { route } = FAMILIES[opp.family];
  const next = plan.tasks.filter((t) => t.opp === opp.id && pctOf(plan, t.id) < 100).sort((a, b) => a.seq - b.seq)[0];
  return next ? Math.max(0, route.indexOf(next.area)) : route.length;
}

/** Cumplimiento de la semana actual. */
export const weekScore = (plan: Plan, against?: Against, measure?: Measure) => score(plan, inThisWeek, against, measure);
