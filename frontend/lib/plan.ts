import { clockAt, DAYS, NOW, workedUntil, type Moment } from "./calendar.ts";
import { AREAS, areaOf, FAMILIES } from "./sample.ts";
import type { AreaId, Opp, Plan, Task } from "./types.ts";

export const cell = (area: AreaId, day: number) => `${area}-${day}`;
const sum = <T>(list: T[], value: (item: T) => number) => list.reduce((total, item) => total + value(item), 0);

/* ---------- Capacidad y carga ---------- */

export const presentIn = (plan: Plan, area: AreaId, day: number) => plan.present[cell(area, day)] ?? areaOf(area).people;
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

export type Slot = { start: number; end: number };

/** Hora de inicio y fin de cada actividad: en cada área se toma a quien queda libre antes. */
export function timetable(plan: Plan, tasks = plan.tasks): Map<string, Slot> {
  const slots = new Map<string, Slot>();
  const groups = Map.groupBy(tasks, (t) => cell(t.area, t.day));
  for (const group of groups.values()) {
    const people = Math.max(1, presentIn(plan, group[0].area, group[0].day), ...group.map((t) => t.people));
    const free = new Array<number>(people).fill(0);
    for (const task of group) {
      if (task.slot) {
        slots.set(task.id, task.slot);
        continue;
      }
      free.sort((a, b) => a - b);
      const needed = Math.max(1, task.people);
      const start = free[needed - 1];
      const end = start + (duration(task) ?? task.minutes);
      free.fill(end, 0, needed);
      slots.set(task.id, { start, end });
    }
  }
  return slots;
}

export function slotLabel(slot: Slot, day: number): string {
  if (slot.start >= DAYS[day].minutes) return "Fuera del turno";
  const start = clockAt(slot.start, true);
  return slot.end > DAYS[day].minutes ? `Desde ${start}, no termina` : `${start} a ${clockAt(slot.end)}`;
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
export const openWait = (plan: Plan, task: string) => plan.waits.find((w) => w.task === task && w.closed === undefined);

/** Qué alimenta el cumplimiento sigue abierto (pregunta 22): entra como parámetro. */
export type Measure = "avance" | "minutos";
/** Con qué plan se compara sigue abierto (pregunta 19): entra como parámetro. */
export type Against = "original" | "vigente";

export function earned(plan: Plan, task: Task, measure: Measure = "avance"): number {
  if (measure === "avance") return (task.minutes * pctOf(plan, task.id)) / 100;
  /* Los minutos reales son de reloj, como los imprime la hoja; el trabajo se cuenta por persona (RN-01). */
  const people = task.perBatch ? 1 : Math.max(1, task.people);
  return Math.min(task.minutes, (plan.progress[task.id]?.minutes ?? 0) * people);
}

export type Score = { total: number; planned: number; earned: number; spi: number | null; done: number; due: number };

export function score(plan: Plan, filter: (t: Task) => boolean, against: Against = "original", measure: Measure = "avance", at = NOW): Score {
  const reference = (against === "original" ? plan.baseline : plan.tasks).filter(filter);
  const slots = timetable(plan, against === "original" ? plan.baseline : plan.tasks);
  const total = sum(reference, (t) => t.minutes);
  const planned = sum(reference, (t) => t.minutes * plannedShare(slots.get(t.id)!, t.day, at));
  const won = sum(plan.tasks.filter(filter), (t) => earned(plan, t, measure));
  return { total, planned, earned: won, spi: planned ? won / planned : null, done: total ? won / total : 0, due: total ? planned / total : 0 };
}

/** Debían haber terminado y no están al 100 %, de la más antigua a la más nueva. */
export function overdue(plan: Plan, at = NOW): { task: Task; end: number }[] {
  const slots = timetable(plan);
  return plan.tasks
    .filter((t) => pctOf(plan, t.id) < 100 && plannedShare(slots.get(t.id)!, t.day, at) === 1)
    .map((task) => ({ task, end: slots.get(task.id)!.end }))
    .sort((a, b) => a.task.day - b.task.day || a.end - b.end);
}

/* ---------- Estado de una O.P.P. ---------- */

/** Umbrales del prototipo, por confirmar con la persona cliente. */
export const THRESHOLDS = { onTrack: 0.95, atRisk: 0.9 };

export type Tone = "ok" | "warn" | "bad" | "idle" | "hold";
export type Status = { tone: Tone; text: string };

export const delivered = (opp: Opp) => sum(opp.deliveries, (d) => d.qty);
export const finishDay = (tasks: Task[], opp: string) => {
  const days = tasks.filter((t) => t.opp === opp).map((t) => t.day);
  return days.length ? Math.max(...days) : null;
};
export const isLate = (opp: Opp, finish: number | null) => finish !== null && DAYS[finish].iso > opp.commercial;

export function oppStatus(plan: Plan, opp: Opp): Status {
  const own = plan.tasks.filter((t) => t.opp === opp.id);
  if (delivered(opp) >= opp.qty) return { tone: "ok", text: "Entregado" };
  if (own.length && own.every((t) => pctOf(plan, t.id) === 100)) return { tone: "ok", text: "Culminado" };
  if (isLate(opp, finishDay(plan.tasks, opp.id))) return { tone: "bad", text: "No llega a su fecha" };
  if (own.some((t) => openWait(plan, t.id))) return { tone: "hold", text: "En espera" };
  const spare = overloads(plan).find((o) => own.some((t) => t.area === o.area && t.day === o.day));
  if (spare) return { tone: "bad", text: "No cabe" };
  const { spi } = score(plan, (t) => t.opp === opp.id);
  return spiStatus(spi);
}

export function spiStatus(spi: number | null): Status {
  if (spi === null) return { tone: "idle", text: "Sin iniciar" };
  if (spi >= THRESHOLDS.onTrack) return { tone: "ok", text: "En plazo" };
  return spi >= THRESHOLDS.atRisk ? { tone: "warn", text: "En riesgo" } : { tone: "bad", text: "Atrasado" };
}

export const worst = (list: Status[]): Status => {
  const rank: Tone[] = ["bad", "warn", "hold", "ok", "idle"];
  return list.toSorted((a, b) => rank.indexOf(a.tone) - rank.indexOf(b.tone))[0] ?? { tone: "idle", text: "Sin iniciar" };
};

/** Paso de la ruta en que va: el área de su primera actividad sin terminar. */
export function routeStep(plan: Plan, opp: Opp): number {
  const route = FAMILIES[opp.family].route;
  const next = plan.tasks.filter((t) => t.opp === opp.id && pctOf(plan, t.id) < 100).sort((a, b) => a.seq - b.seq)[0];
  return next ? Math.max(0, route.indexOf(next.area)) : route.length;
}

/* ---------- Guardado ---------- */

const isRecord = (value: unknown): value is Record<string, unknown> => typeof value === "object" && value !== null && !Array.isArray(value);

/** Lo guardado puede venir de otra versión o estar dañado: solo se usa si todo encaja. */
export function isPlan(value: unknown): value is Plan {
  if (!isRecord(value)) return false;
  const lists = ["orders", "opps", "tasks", "baseline", "waits", "log"].every((key) => Array.isArray(value[key]));
  if (!lists || !["progress", "present", "overtime"].every((key) => isRecord(value[key]))) return false;
  const { orders, opps, tasks, baseline } = value as Plan;
  const orderIds = new Set(orders.map((o) => o?.id));
  const oppIds = new Set(opps.map((o) => o?.id));
  return opps.every((o) => orderIds.has(o?.order) && o.family in FAMILIES && Array.isArray(o.deliveries)) &&
    [...tasks, ...baseline].every((t) => oppIds.has(t?.opp) && DAYS[t.day] !== undefined && AREAS.some((a) => a.id === t.area));
}
