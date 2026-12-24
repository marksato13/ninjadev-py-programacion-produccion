import { NOW } from "./calendar.ts";
import { plannedShare, timetable } from "./plan.ts";
import type { Area, AreaId, FamilyId, Opp, Order, Plan, Progress, Task, Wait } from "./types.ts";

/* Todo lo de este archivo es inventado: pedidos, productos, cantidades, tiempos y personas. */

export const AREAS: Area[] = [
  { id: "con", name: "Concreto", people: 4 },
  { id: "met", name: "Carp. metálica", people: 3 },
  { id: "mad", name: "Carp. madera", people: 2 },
  { id: "fib", name: "Fibra de vidrio", people: 2 },
  { id: "pin", name: "Pintura", people: 2 },
  { id: "imp", name: "Impresión", people: 1 },
  { id: "ens", name: "Ensamble", people: 3 },
  { id: "gen", name: "Generales", people: 2 },
];
export const areaOf = (id: AreaId) => AREAS.find((area) => area.id === id)!;

/** Rutas provisionales por familia (pregunta 2). */
export const FAMILIES: Record<FamilyId, { name: string; route: AreaId[] }> = {
  fibra: { name: "Señal en fibra", route: ["fib", "imp", "ens", "gen"] },
  acp: { name: "Señal en ACP", route: ["imp", "mad", "ens", "gen"] },
  poste: { name: "Poste metálico", route: ["met", "pin", "gen"] },
  grande: { name: "Señal grande", route: ["met", "fib", "imp", "ens", "gen"] },
  concreto: { name: "Concreto", route: ["con", "gen"] },
};

export const WAIT_REASONS = [
  "Falta de material",
  "Espera de otra área",
  "Espera de O.P. o información",
  "Falla o mantenimiento de equipo",
  "Falta de personal",
  "Otro",
];

export const ORDER_COLORS = ["#6B6B69", "#1F5FBF", "#7A45C4", "#0E7C70", "#C2410C", "#8A5A2B", "#B0287A", "#4A7A1E"];

const orders: Order[] = ["PV-0407", "PV-0409", "PV-0410", "PV-0411", "PV-0412", "PV-0413", "PV-0414"].map((id, i) => ({
  id,
  color: ORDER_COLORS[i],
  priority: id === "PV-0412" ? "alta" : "normal",
}));

type OppRow = [string, string, string, number, FamilyId, string, string, number?];
const oppRows: OppRow[] = [
  ["OPP-0198", "PV-0407", "Hito de concreto", 100, "concreto", "2026-12-02", "2026-12-01", 60],
  ["OPP-0201", "PV-0409", "Señal en fibra 60 × 60 cm", 40, "fibra", "2026-12-02", "2026-12-02", 20],
  ["OPP-0202", "PV-0409", "Señal en fibra Ø 60 cm", 25, "fibra", "2026-12-04", "2026-12-03"],
  ["OPP-0203", "PV-0409", "Poste metálico 3 m", 12, "poste", "2026-12-04", "2026-12-04"],
  ["OPP-0204", "PV-0410", "Señal en ACP 120 × 80 cm", 6, "acp", "2026-12-04", "2026-12-04"],
  ["OPP-0205", "PV-0410", "Señal grande con estructura", 2, "grande", "2026-12-07", "2026-12-05"],
  ["OPP-0206", "PV-0411", "Hito de concreto", 80, "concreto", "2026-12-08", "2026-12-07"],
  ["OPP-0207", "PV-0411", "Delineador de concreto", 50, "concreto", "2026-12-08", "2026-12-08"],
  ["OPP-0208", "PV-0412", "Poste metálico 2,5 m", 20, "poste", "2026-12-03", "2026-12-03"],
  ["OPP-0209", "PV-0413", "Señal en fibra 75 × 75 cm", 30, "fibra", "2026-12-09", "2026-12-04"],
  ["OPP-0210", "PV-0413", "Poste metálico 3 m", 8, "poste", "2026-12-08", "2026-12-04"],
  ["OPP-0211", "PV-0413", "Señal en ACP 240 × 120 cm", 4, "acp", "2026-12-11", "2026-12-10"],
  ["OPP-0212", "PV-0413", "Poste doble 3,5 m", 6, "poste", "2026-12-07", "2026-12-05"],
  ["OPP-0213", "PV-0414", "Poste metálico 2,5 m", 30, "poste", "2026-12-11", "2026-12-09"],
];
const opps: Opp[] = oppRows.map(([id, order, product, qty, family, commercial, planned, delivered]) => ({
  id, order, product, qty, family, commercial, planned,
  deliveries: delivered ? [{ day: 0, qty: delivered }] : [],
}));

type Extra = Pick<Task, "lot" | "units" | "perBatch"> & { wait?: string };
type Row = [AreaId, number, string, string, number, number, Extra?];
/* área, día, O.P.P., actividad, horas de una persona, personas */
const rows: Row[] = [
  ["con", 0, "0206", "Vaciado, primer lote", 10, 2, { units: 30 }],
  ["con", 0, "0207", "Encofrado y armado", 12, 2],
  ["con", 0, "0206", "Habilitado de fierro", 8, 1],
  ["con", 1, "0206", "Vaciado, segundo lote", 10, 2, { units: 30 }],
  ["con", 1, "0207", "Vaciado, primer lote", 9, 2, { units: 25 }],
  ["con", 1, "0206", "Desmoldado", 4, 1, { lot: "lote 1", units: 30 }],
  ["con", 1, "0206", "Pulido", 7, 1, { lot: "lote 1", units: 30 }],
  ["con", 2, "0206", "Vaciado, tercer lote", 7, 2, { units: 20 }],
  ["con", 2, "0207", "Vaciado, segundo lote", 9, 2, { units: 25 }],
  ["con", 2, "0206", "Desmoldado", 4, 1, { lot: "lote 2", units: 30 }],
  ["con", 2, "0207", "Desmoldado", 3, 1, { lot: "lote 1", units: 25 }],
  ["con", 2, "0206", "Pulido", 7, 1, { lot: "lote 2", units: 30 }],
  ["con", 3, "0206", "Base blanca", 10, 2, { units: 50 }],
  ["con", 3, "0207", "Pulido", 8, 1],
  ["con", 3, "0207", "Desmoldado", 3, 1, { lot: "lote 2", units: 25 }],
  ["con", 3, "0206", "Desmoldado y pulido", 8, 1, { lot: "lote 3", units: 20 }],
  ["con", 4, "0206", "Rotulado", 12, 2],
  ["con", 4, "0207", "Pintado", 10, 2],
  ["con", 5, "0206", "Base blanca, último lote", 6, 2, { units: 30 }],

  ["met", 0, "0208", "Corte y soldadura de base", 12, 2],
  ["met", 0, "0203", "Corte y perforado", 4, 1],
  ["met", 0, "0205", "Corte de la estructura", 5, 1],
  ["met", 0, "0212", "Corte de tubo", 3, 1],
  ["met", 0, "0210", "Corte de tubo", 3, 1],
  ["met", 1, "0208", "Limpieza y desengrase", 4, 1],
  ["met", 1, "0205", "Armado de la estructura", 8, 2],
  ["met", 1, "0203", "Soldadura de base", 5, 1],
  ["met", 1, "0210", "Soldadura de base", 3, 1],
  ["met", 1, "0212", "Soldadura de brazo", 4, 1],
  ["met", 2, "0205", "Soldadura de anclajes", 9, 2],
  ["met", 2, "0203", "Limpieza y desengrase", 3, 1],
  ["met", 2, "0212", "Limpieza y desengrase", 2, 1],
  ["met", 2, "0213", "Corte y perforado", 8, 2],
  ["met", 3, "0205", "Prueba de montaje", 5, 1],
  ["met", 3, "0210", "Limpieza y desengrase", 2, 1],
  ["met", 3, "0213", "Soldadura de base", 12, 2],
  ["met", 4, "0213", "Limpieza y desengrase", 4, 1],

  ["mad", 1, "0204", "Habilitado del bastidor", 4, 1],
  ["mad", 2, "0204", "Armado del bastidor", 6, 2],
  ["mad", 3, "0211", "Habilitado del bastidor", 5, 1],

  ["fib", 0, "0205", "Laminado de piezas", 6, 2],
  ["fib", 0, "0209", "Corte de planchas", 4, 1],
  ["fib", 1, "0209", "Lijado y perforado", 6, 1],
  ["fib", 1, "0205", "Desmoldado de piezas", 3, 1],
  ["fib", 2, "0209", "Preparación de superficie", 4, 1],
  ["fib", 3, "0205", "Forrado de la estructura", 10, 2],
  ["fib", 4, "0205", "Masillado y acabado", 6, 2],

  ["pin", 1, "0208", "Anticorrosivo", 8, 2],
  ["pin", 2, "0203", "Lijado", 5, 1],
  ["pin", 2, "0208", "Lijado entre capas", 4, 1],
  ["pin", 2, "0203", "Anticorrosivo", 3, 1],
  ["pin", 3, "0208", "Base y franjas", 14, 2],
  ["pin", 3, "0203", "Base y franjas", 9, 2],
  ["pin", 3, "0208", "Acabado y retoque", 4, 1],
  ["pin", 3, "0212", "Anticorrosivo", 2, 1],
  ["pin", 4, "0212", "Base y franjas", 5, 1],
  ["pin", 4, "0210", "Anticorrosivo y pintura", 3, 1, { wait: "Falta de material" }],

  ["imp", 0, "0201", "Impresión", 0.8, 1, { perBatch: true, units: 20 }],
  ["imp", 0, "0202", "Impresión", 0.6, 1, { perBatch: true }],
  ["imp", 0, "0204", "Impresión a dos caras", 1.5, 1],
  ["imp", 0, "0202", "Laminado", 2, 1],
  ["imp", 1, "0209", "Impresión y laminado", 3.3, 1],
  ["imp", 1, "0201", "Laminado", 2, 1, { units: 20 }],
  ["imp", 1, "0211", "Prueba de color", 2, 1, { wait: "Espera de O.P. o información" }],
  ["imp", 2, "0205", "Corte de vinilo", 4, 1],
  ["imp", 2, "0212", "Impresión de vinilo", 1.5, 1],
  ["imp", 3, "0205", "Corte de leyenda", 6, 1],
  ["imp", 4, "0205", "Laminado", 2, 1],

  ["ens", 0, "0202", "Pegado y perfilado", 6, 2],
  ["ens", 0, "0201", "Corte y pegado de lámina", 6, 2, { units: 20 }],
  ["ens", 0, "0204", "Corte de panel", 1, 1],
  ["ens", 1, "0202", "Remachado", 4, 1],
  ["ens", 1, "0209", "Pegado y perfilado", 8, 2],
  ["ens", 1, "0204", "Pegado de vinilo", 4, 2],
  ["ens", 1, "0201", "Remachado", 3, 1, { units: 20 }],
  ["ens", 2, "0209", "Remachado", 5, 1],
  ["ens", 2, "0202", "Control de calidad", 2, 1],
  ["ens", 3, "0204", "Montaje en el bastidor", 5, 2],
  ["ens", 3, "0209", "Control de calidad", 2, 1],
  ["ens", 4, "0205", "Montaje del panel", 8, 3],
  ["ens", 5, "0205", "Control final", 3, 2],

  ["gen", 1, "0198", "Embalaje, última entrega", 4, 2, { units: 40 }],
  ["gen", 2, "0201", "Embalaje", 1.5, 1, { units: 20 }],
  ["gen", 3, "0202", "Embalaje", 2.5, 1],
  ["gen", 3, "0208", "Embalaje", 2, 1],
  ["gen", 4, "0209", "Embalaje", 2, 1],
  ["gen", 4, "0203", "Embalaje", 1.5, 1],
  ["gen", 4, "0204", "Embalaje", 1, 1],
  ["gen", 5, "0205", "Embalaje", 2, 2],
  ["gen", 5, "0212", "Embalaje", 1, 1],

  /* Semana siguiente */
  ["pin", 6, "0213", "Anticorrosivo", 8, 2],
  ["pin", 7, "0213", "Base y franjas", 16, 2],
  ["gen", 7, "0206", "Embalaje", 6, 2],
  ["gen", 7, "0207", "Embalaje", 4, 2],
  ["gen", 8, "0213", "Embalaje", 3, 1],
  ["ens", 8, "0211", "Montaje en el bastidor", 6, 2],
  ["gen", 9, "0211", "Embalaje", 1, 1],
  ["gen", 6, "0210", "Embalaje", 1, 1],
];

function buildTasks(): Task[] {
  const tasks = rows.map(([area, day, code, name, hoursOfOne, people, extra], i): Task => ({
    id: `a${i + 1}`, root: `a${i + 1}`, opp: `OPP-${code}`, area, day, name, people, seq: 0,
    minutes: Math.round(hoursOfOne * 60),
    ...(extra?.lot && { lot: extra.lot }),
    ...(extra?.units && { units: extra.units }),
    ...(extra?.perBatch && { perBatch: true }),
  }));
  for (const opp of opps) {
    const route = FAMILIES[opp.family].route;
    tasks
      .filter((task) => task.opp === opp.id)
      .sort((a, b) => a.day - b.day || route.indexOf(a.area) - route.indexOf(b.area))
      .forEach((task, i) => (task.seq = i));
  }
  return tasks;
}

/** Actividades que van por detrás de lo planificado en el ejemplo. */
const BEHIND: Record<string, number> = {
  "0202 Pegado y perfilado": 75,
  "0205 Laminado de piezas": 50,
  "0208 Corte y soldadura de base": 75,
  "0208 Limpieza y desengrase": 50,
  "0205 Armado de la estructura": 25,
  "0211 Prueba de color": 0,
};

export function samplePlan(): Plan {
  const tasks = buildTasks();
  const plan: Plan = {
    orders: structuredClone(orders), opps: structuredClone(opps), tasks, baseline: structuredClone(tasks),
    progress: {}, waits: [], present: {}, overtime: {}, log: [],
  };
  const times = timetable(plan, tasks);
  const progress: Record<string, Progress> = {};
  for (const task of tasks) {
    const share = plannedShare(times.get(task.id)!, task.day, NOW);
    if (share === 0) continue;
    const pct = BEHIND[`${task.opp.slice(4)} ${task.name}`] ?? Math.round(share * 20) * 5;
    progress[task.id] = pct === 100 ? { pct, minutes: task.minutes } : { pct };
  }
  const waits: Wait[] = rows.flatMap(([, day, , , , , extra], i) =>
    extra?.wait
      ? [{
          id: `e${i}`, task: `a${i + 1}`, reason: extra.wait,
          detail: day === 4 ? "Falta esmalte negro" : "Falta el arte aprobado",
          from: Math.min(day, NOW.day), until: day === 4 ? 3 : 2, lost: 0,
        }]
      : [],
  );
  return { ...plan, progress, waits };
}
