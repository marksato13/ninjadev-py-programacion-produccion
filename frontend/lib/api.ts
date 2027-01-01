import type { components } from "./api-types.ts";
import { makeDay, type Calendar, type Period } from "./calendar.ts";
import { orderColor, type Reference } from "./reference.ts";
import type { Plan, Task } from "./types.ts";

type Schemas = components["schemas"];
export type ApiPlan = Schemas["PlanOut"];
export type ApiVersion = Schemas["VersionOut"];
export type ApiChange = Schemas["ChangeOut"];
export type ApiUser = Schemas["UserOut"];
export type ApiSession = Schemas["SessionOut"];
export type OrderInput = Schemas["OrderIn"];
export type BreakdownInput = Schemas["BreakdownIn"];
export type RescheduleInput = Schemas["RescheduleIn"];
export type OrderEdit = Schemas["OrderEditIn"];
export type ApiHoliday = Schemas["HolidayOut"];
export type ApiType = Schemas["TypeOut"];
export type ApiAccount = Schemas["AccountOut"];
export type ApiRoles = Schemas["RolesOut"];
export type ApiSecondFactor = Schemas["SecondFactorOut"];
export type ApiSecondFactorStart = Schemas["SecondFactorStartOut"];
export type ApiRecoveryCodes = Schemas["RecoveryCodesOut"];
export type ApiPasswordLink = Schemas["PasswordLinkOut"];
export type ApiContent = Schemas["ContentOut"];
export type ApiCatalog = Schemas["CatalogOut"];
export type ApiProduct = Schemas["ProductOut"];
export type ApiArticle = Schemas["ArticleOut"];
export type ApiRequest = Schemas["RequestOut"];
export type ApiCustomer = Schemas["CustomerOut"];
export type ApiContact = Schemas["ContactOut"];
export type ApiQuote = Schemas["QuoteOut"];
export type ApiReady = Schemas["ReadyOut"];
export type ApiMaterial = Schemas["MaterialOut"];
export type ApiMove = Schemas["StockMoveOut"];
export type ApiOpenLine = Schemas["OpenLineOut"];
export type ApiSupplier = Schemas["SupplierOut"];
export type ApiPurchaseRequest = Schemas["PurchaseRequestOut"];
export type ApiChecklist = Schemas["ChecklistOut"];
export type ApiQualityLine = Schemas["QualityLineOut"];
export type ApiInspection = Schemas["InspectionOut"];
export type ApiIssue = Schemas["IssueOut"];
export type ApiShippable = Schemas["ShippableOut"];
export type ApiDispatch = Schemas["DispatchOut"];
export type ApiCrew = Schemas["CrewOut"];
export type ApiInstallation = Schemas["InstallationOut"];
export type ApiMachines = Schemas["MachinesOut"];
export type ApiMaintenance = Schemas["MaintenanceOut"];
export type ApiSummary = Schemas["SummaryOut"];
export type ApiPurchase = Schemas["PurchaseOut"];
export type ApiHistory = Schemas["HistoryOut"];
export type ApiMails = Schemas["MailsOut"];
export type ApiMail = Schemas["InboundOut"];
export type ApiMailbox = Schemas["MailboxOut"];
export type ApiPrepared = Schemas["OutboundOut"];
export type Mode = Schemas["ConfirmIn"]["mode"];

/** Un plan del servidor con todo lo que hace falta para leerlo. */
export type Snapshot = { version: number; demo: boolean; resettable: boolean; calendar: Calendar; reference: Reference; plan: Plan };

/** Lo anotado para un día que dejó de trabajarse no pasa a otro: se descarta. */
function cells(list: Schemas["CellOut"][], days: { iso: string }[]): Record<string, number> {
  const known = new Map(days.map((d, i) => [d.iso, i]));
  return Object.fromEntries(list.filter((c) => known.has(c.day)).map((c) => [`${c.area}-${known.get(c.day)}`, c.value]));
}

/** De fecha a posición en el calendario. Un día que dejó de trabajarse cuenta como el siguiente. */
function indexer(days: { iso: string }[]) {
  const known = new Map(days.map((d, i) => [d.iso, i]));
  return (iso: string) => {
    const found = known.get(iso) ?? days.findIndex((d) => d.iso > iso);
    return found < 0 ? days.length - 1 : found;
  };
}

const toTasks = (blocks: Schemas["BlockOut"][], day: (iso: string) => number): Task[] =>
  blocks.map(({ activity, line, per_batch, ...b }) => ({ ...b, root: activity, opp: line, perBatch: per_batch, day: day(b.day) }));

export function toSnapshot(api: ApiPlan): Snapshot {
  const days = api.days.map((d, i) => makeDay(i, d.week, d.day, d.periods as Period[]));
  const day = indexer(days);
  const reasons = api.reasons.map((r) => ({ id: r.id, name: r.name, needsDetail: r.needs_detail }));
  return {
    version: api.version,
    demo: api.demo,
    resettable: api.resettable,
    calendar: { days, now: { day: day(api.now.day), clock: api.now.clock } },
    reference: {
      areas: api.areas.map((a) => ({ id: a.code, name: a.name, people: a.people })),
      families: Object.fromEntries(api.families.map((f) => [f.code, { name: f.name, route: f.route }])),
      reasons,
      settings: {
        overtimePerPerson: api.settings.overtime_per_person, against: api.settings.compare_with, measure: api.settings.measure_with,
        onTrack: api.settings.spi_on_track, atRisk: api.settings.spi_at_risk,
      },
    },
    plan: {
      orders: api.orders.map((o, i) => ({ id: o.number, priority: o.priority, color: orderColor(i), quote: o.quote, customer: o.customer })),
      opps: api.lines.map((l) => ({
        id: l.code, order: l.order, product: l.product, qty: l.quantity, family: l.family, state: l.status,
        commercial: l.commercial, planned: l.planned, deliveries: l.deliveries.map((d) => ({ day: d.day, qty: d.quantity })), finished: l.finished,
      })),
      tasks: toTasks(api.blocks, day),
      baseline: toTasks(api.baseline, day),
      progress: Object.fromEntries(api.progress.map((p) => [p.block, { pct: p.pct, ...(p.minutes !== null && { minutes: p.minutes }) }])),
      waits: api.waits.map((w) => ({
        id: w.id, task: w.block, reason: reasons.find((r) => r.id === w.reason)!.name, detail: w.detail, until: w.expected, closed: w.closed, lost: w.lost_minutes,
      })),
      staff: cells(api.staff, days),
      present: cells(api.present, days),
      overtime: cells(api.overtime, days),
      log: api.log.map((l) => ({ id: l.id, who: l.who, text: l.summary, reason: l.reason })),
    },
  };
}

/* ---------- Simulaciones ---------- */

export type Change = { task: Task; from: number; to: { day: number; minutes: number }[]; overdue: boolean };
export type Finish = { opp: string; before: number; after: number; late: boolean };
export type Simulation = {
  tasks: Task[];
  overtime: Record<string, number>;
  addedOvertime: number;
  changes: Change[];
  finishes: Finish[];
  /** Minutos que no entran en las semanas programables. Con algo aquí no se puede confirmar. */
  unplaced: number;
  pending: number;
  kept: number;
};
export type Simulations = { version: number; sims: Record<Mode, Simulation> };

export function toSimulations(api: Schemas["SimulationsOut"], plan: Plan, days: { iso: string }[]): Simulations {
  const day = indexer(days);
  const tasks = new Map(plan.tasks.map((t) => [t.id, t]));
  const one = (sim: Schemas["SimulationOut"]): Simulation => ({
    tasks: toTasks(sim.blocks, day), overtime: cells(sim.overtime, days), addedOvertime: sim.added_overtime,
    changes: sim.moves.flatMap((m) => {
      const task = tasks.get(m.block);
      return task ? [{ task, from: task.day, to: m.pieces.map((p) => ({ day: day(p.day), minutes: p.minutes })), overdue: m.overdue }] : [];
    }),
    finishes: sim.finishes.map((f) => ({ opp: f.line, before: day(f.before), after: day(f.after), late: f.late })),
    unplaced: sim.unplaced, pending: sim.pending, kept: sim.kept,
  });
  return { version: api.version, sims: { primero: one(api.primero), extra: one(api.extra), fecha: one(api.fecha) } };
}

export const toFit = (api: Schemas["FitOut"], days: { iso: string }[]) => ({ tasks: toTasks(api.blocks, indexer(days)), unplaced: api.unplaced });

/* ---------- Peticiones ---------- */

export class ApiError extends Error {
  readonly status: number;
  /** El servidor no llegó a decir qué pasó. */
  readonly unclear: boolean;
  constructor(status: number, message: string, unclear = false) {
    super(message);
    this.status = status;
    this.unclear = unclear;
  }
}

const OFFLINE = "No hay conexión con el servidor.";

/** Lo que dice el servidor, si lo dice en una frase; si no, un texto propio. */
export async function readError(response: Response): Promise<ApiError> {
  const body = (await response.json().catch(() => null)) as { detail?: unknown } | null;
  if (typeof body?.detail === "string") return new ApiError(response.status, body.detail);
  if (response.status >= 500) return new ApiError(response.status, "El servidor falló.", true);
  return new ApiError(response.status, "El servidor no aceptó los datos. No se guardó nada.");
}

export async function request<T>(method: "GET" | "POST" | "PUT" | "DELETE", path: string, body?: unknown, signal?: AbortSignal): Promise<T> {
  let response: Response;
  try {
    response = await fetch(`/api${path}`, {
      method, signal, cache: "no-store",
      ...(body !== undefined && { headers: { "content-type": "application/json" }, body: JSON.stringify(body) }),
    });
  } catch (error) {
    if (signal?.aborted) throw error;
    throw new ApiError(0, OFFLINE, true);
  }
  if (!response.ok) throw await readError(response);
  return (await response.json()) as T;
}
