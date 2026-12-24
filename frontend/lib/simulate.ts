import { DAYS, NOW, workedUntil, type Moment } from "./calendar.ts";
import { capacity, cell, finishDay, isLate, openWait, overdue, pctOf, timetable } from "./plan.ts";
import type { AreaId, Plan, Task } from "./types.ts";

/**
 * Reprogramación por días en el navegador, provisional hasta que exista la API (#75).
 * El reparto definitivo es el del motor del servidor.
 */

/**
 * primero: el urgente va delante y los demás ceden sitio.
 * extra: igual, pero con horas extra para que los demás no se corran.
 * fecha: nadie cede sitio; lo que no cabe del pedido pasa a los días siguientes.
 */
export type Mode = "extra" | "primero" | "fecha";
export type Request = {
  opp: string;
  /** Desde cuándo cambia el plan. Lo anterior no se toca. */
  from: Moment;
  mode: Mode;
  /** Tope de minutos extra por persona y día. Si se programan antes sigue abierto (pregunta 5). */
  overtimePerPerson: number;
};
export type Change = { task: Task; from: number; to: { day: number; minutes: number }[]; overdue: boolean };
export type Finish = { opp: string; before: number; after: number; late: boolean };
export type Simulation = {
  tasks: Task[];
  overtime: Record<string, number>;
  addedOvertime: number;
  changes: Change[];
  finishes: Finish[];
  /** Minutos que no entran en las dos semanas. Con algo aquí no se puede confirmar. */
  unplaced: number;
  pending: number;
  kept: number;
};

type Item = { task: Task; minutes: number; day: number; overdue: boolean };
/** Por debajo de media hora no vale la pena partir una actividad. */
const MIN_PIECE = 30;

function createBoard(plan: Plan, from: Moment, fixed: Task[]) {
  const elapsed = workedUntil(from.day, from.clock) / DAYS[from.day].minutes;
  const used = new Map<string, number>();
  for (const t of fixed) if (t.day >= from.day) used.set(cell(t.area, t.day), (used.get(cell(t.area, t.day)) ?? 0) + t.minutes);
  const free = (area: AreaId, day: number) => {
    const total = capacity(plan, area, day);
    return Math.max(0, total - (used.get(cell(area, day)) ?? 0));
  };
  /* Lo que ya pasó del primer día se descuenta como ocupado, salvo lo que fixed ya cuenta. */
  if (elapsed > 0) {
    for (const area of new Set(plan.tasks.map((t) => t.area))) {
      const key = cell(area, from.day);
      used.set(key, Math.max(used.get(key) ?? 0, Math.ceil(capacity(plan, area, from.day) * elapsed)));
    }
  }
  return { free, take: (area: AreaId, day: number, minutes: number) => used.set(cell(area, day), (used.get(cell(area, day)) ?? 0) + minutes) };
}

type Placement = { day: number; minutes: number }[];

function fill(
  item: Item, start: number, board: ReturnType<typeof createBoard>,
  room: (day: number, free: number) => number, onTake: (day: number, minutes: number, normal: number) => void,
): { pieces: Placement; left: number } {
  const pieces: Placement = [];
  let left = item.minutes;
  for (let day = start; day < DAYS.length && left > 0; day++) {
    const free = board.free(item.task.area, day);
    const available = Math.floor(room(day, free));
    const wholeOnly = item.task.perBatch && left <= DAYS[day].minutes;
    const minutes = Math.min(available, left);
    if (minutes <= 0 || (minutes < left && (wholeOnly || minutes < MIN_PIECE))) continue;
    pieces.push({ day, minutes });
    board.take(item.task.area, day, minutes);
    onTake(day, minutes, Math.min(minutes, free));
    left -= minutes;
  }
  return { pieces, left };
}

/** Parte una actividad con identificadores que nadie haya usado: el avance y las esperas se guardan por identificador. */
function createSplitter(plan: Plan) {
  const used = new Set([...plan.tasks, ...plan.baseline].map((t) => t.id).concat(Object.keys(plan.progress), plan.waits.map((w) => w.task)));
  return (task: Task, pieces: Placement): Task[] => pieces.map((p) => {
    let n = 1;
    while (used.has(`${task.root}.${n}`)) n++;
    const id = `${task.root}.${n}`;
    used.add(id);
    return { ...task, id, day: p.day, minutes: p.minutes };
  });
}

export function simulate(plan: Plan, request: Request): Simulation {
  const { from, mode } = request;
  const elapsed = workedUntil(from.day, from.clock) / DAYS[from.day].minutes;
  const late = new Set(overdue(plan).map((o) => o.task.id));
  const priority = new Map(plan.opps.map((o) => [o.id, plan.orders.find((p) => p.id === o.order)?.priority === "alta" ? 0 : 1]));

  const slots = timetable(plan);
  const keep = (task: Task): Task => (task.day <= NOW.day ? { ...task, slot: slots.get(task.id)! } : task);
  const fixed: Task[] = [];
  const items: Item[] = [];
  const held = new Set<string>();
  for (const task of plan.tasks) {
    if (openWait(plan, task.id)) held.add(task.opp);
    const past = task.day < from.day;
    if (pctOf(plan, task.id) === 100 || openWait(plan, task.id) || (past && !late.has(task.id))) {
      fixed.push(keep(task));
      continue;
    }
    /* RN-13: de una actividad a medias solo se programa lo que falta. */
    const share = Math.max(pctOf(plan, task.id) / 100, task.day === from.day ? elapsed : 0);
    const done = Math.floor(task.minutes * share);
    if (done > 0) fixed.push(keep({ ...task, minutes: done }));
    if (done < task.minutes) items.push({ task, minutes: task.minutes - done, day: Math.max(task.day, from.day), overdue: past });
  }

  const board = createBoard(plan, from, fixed);
  const overtime = { ...plan.overtime };
  let addedOvertime = 0;
  /* Las horas extra ya aprobadas siguen disponibles; aquí solo se cuentan las nuevas. */
  const extraUsed = new Map<string, number>();
  const extraRoom = (area: AreaId, day: number) => {
    const people = capacity(plan, area, day) / DAYS[day].minutes;
    const limit = Math.max(plan.overtime[cell(area, day)] ?? 0, mode === "extra" ? people * request.overtimePerPerson : 0);
    return Math.max(0, limit - (extraUsed.get(cell(area, day)) ?? 0));
  };

  const ends = new Map<string, number>();
  const spent = new Map<number, number>();
  const placed = new Map<string, Placement>();
  let unplaced = 0;

  const place = (item: Item) => {
    const { task } = item;
    const mine = task.opp === request.opp;
    const before = plan.tasks.filter((t) => t.opp === task.opp && t.seq < task.seq);
    const delayed = before.filter((t) => (ends.get(t.id) ?? t.day) > t.day).map((t) => ends.get(t.id)!);
    const advance = mine && mode !== "fecha" && !held.has(task.opp);
    const start = advance
      ? Math.max(from.day, ...before.map((t) => ends.get(t.id) ?? t.day))
      : Math.max(item.day, ...delayed);

    const { pieces, left } = fill(
      item, start, board,
      (day, free) => {
        /* Al adelantar, los pasos del mismo producto van uno tras otro y tienen que caber en el turno. */
        const lane = task.perBatch ? 1 : Math.max(1, task.people);
        if (advance && day < item.day) return Math.min(free, (DAYS[day].minutes - (spent.get(day) ?? 0)) * lane);
        return free + extraRoom(task.area, day);
      },
      (day, minutes, normal) => {
        const key = cell(task.area, day);
        const extra = minutes - normal;
        if (extra > 0) {
          extraUsed.set(key, (extraUsed.get(key) ?? 0) + extra);
          const total = extraUsed.get(key)!;
          if (total > (overtime[key] ?? 0)) {
            addedOvertime += total - (overtime[key] ?? 0);
            overtime[key] = total;
          }
        }
        if (mine) spent.set(day, (spent.get(day) ?? 0) + (task.perBatch ? minutes : minutes / Math.max(1, task.people)));
      },
    );
    unplaced += left;
    placed.set(task.id, pieces);
    ends.set(task.id, pieces.at(-1)?.day ?? DAYS.length - 1);
  };

  /* RN-11: detrás del pedido elegido, la prioridad alta va antes. */
  const order = (a: Item, b: Item) =>
    priority.get(a.task.opp)! - priority.get(b.task.opp)! || a.day - b.day || a.task.seq - b.task.seq;
  const own = items.filter((i) => i.task.opp === request.opp).sort((a, b) => a.task.seq - b.task.seq);
  const others = items.filter((i) => i.task.opp !== request.opp).sort(order);
  const queue = mode === "fecha" ? [...others, ...own] : [...own, ...others];
  for (const item of queue) place(item);

  const changes: Change[] = [];
  const split = createSplitter(plan);
  /* Dentro del día: primero lo que no se toca, en su orden de siempre; después, el orden del reparto. */
  const tasks = [...fixed];
  for (const item of queue) {
    const pieces = placed.get(item.task.id)!;
    const kept = item.minutes === item.task.minutes;
    const same = pieces.length === 1 && pieces[0].day === item.task.day;
    if (kept && pieces.length === 1) tasks.push({ ...item.task, day: pieces[0].day });
    else tasks.push(...split(item.task, pieces));
    if (!same) changes.push({ task: item.task, from: item.task.day, to: pieces, overdue: item.overdue });
  }

  const finishes = plan.opps.flatMap((opp): Finish[] => {
    const before = finishDay(plan.tasks, opp.id);
    const after = finishDay(tasks, opp.id);
    if (before === null || after === null) return [];
    return before === after && opp.id !== request.opp ? [] : [{ opp: opp.id, before, after, late: isLate(opp, after) }];
  });

  return {
    tasks: tasks.sort((a, b) => a.day - b.day),
    overtime, addedOvertime, changes, finishes, unplaced,
    pending: items.reduce((n, i) => n + i.minutes, 0),
    kept: fixed.length,
  };
}

/** Aplica una simulación. Lo ya hecho de una actividad a medias queda como terminado (RN-13). */
export function applySimulation(plan: Plan, sim: Simulation): Plan {
  const original = new Map(plan.tasks.map((t) => [t.id, t]));
  const progress = { ...plan.progress };
  for (const task of sim.tasks) {
    const before = original.get(task.id);
    if (!before || before.minutes === task.minutes || !progress[task.id]) continue;
    const done = (before.minutes * progress[task.id].pct) / 100;
    progress[task.id] = { ...progress[task.id], pct: Math.min(100, Math.round((done / task.minutes) * 100)) };
  }
  return { ...plan, tasks: sim.tasks, overtime: sim.overtime, progress };
}

/** Coloca actividades de un pedido nuevo en los huecos libres, sin mover a nadie (RN-11). */
export function fitNew(plan: Plan, tasks: Task[], from: Moment): { tasks: Task[]; unplaced: number } {
  const board = createBoard(plan, from, plan.tasks);
  const ends = new Map<string, number>();
  const spent = new Map<string, number>();
  const result: Task[] = [];
  const split = createSplitter(plan);
  let unplaced = 0;
  for (const task of tasks.toSorted((a, b) => a.seq - b.seq)) {
    const lane = task.perBatch ? 1 : Math.max(1, task.people);
    const { pieces, left } = fill(
      { task, minutes: task.minutes, day: from.day, overdue: false },
      Math.max(from.day, ends.get(task.opp) ?? 0), board,
      (day, free) => Math.min(free, (DAYS[day].minutes - (spent.get(`${task.opp}-${day}`) ?? 0)) * lane),
      (day, minutes) => spent.set(`${task.opp}-${day}`, (spent.get(`${task.opp}-${day}`) ?? 0) + minutes / lane),
    );
    unplaced += left;
    if (pieces.length) ends.set(task.opp, pieces.at(-1)!.day);
    if (pieces.length === 1) result.push({ ...task, day: pieces[0].day, minutes: pieces[0].minutes });
    else result.push(...split(task, pieces));
  }
  return { tasks: result, unplaced };
}
