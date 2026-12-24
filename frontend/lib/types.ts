export type AreaId = "con" | "met" | "mad" | "fib" | "pin" | "imp" | "ens" | "gen";
export type FamilyId = "fibra" | "acp" | "poste" | "grande" | "concreto";
export type Priority = "normal" | "alta";

export type Area = { id: AreaId; name: string; people: number };
export type Order = { id: string; priority: Priority; color: string; quote?: string; customer?: string };

export type Opp = {
  id: string;
  order: string;
  product: string;
  qty: number;
  family: FamilyId;
  /** Fechas ISO: la del pedido y la que fija planificación. */
  commercial: string;
  planned: string;
  /** Entregas parciales a almacén (RF-14). */
  deliveries: { day: number; qty: number }[];
};

export type Task = {
  id: string;
  /** Actividad de la que sale: al reprogramar, una actividad puede partirse en varias. */
  root: string;
  opp: string;
  area: AreaId;
  day: number;
  /** Minutos de una persona (RN-01). */
  minutes: number;
  people: number;
  name: string;
  /** Orden dentro de la ruta de su O.P.P. */
  seq: number;
  /** Por lote: más personas no acortan la duración. */
  perBatch?: boolean;
  lot?: string;
  units?: number;
  /** Horario ya vivido, en minutos de turno. Se fija al reprogramar para no reescribir lo que pasó. */
  slot?: { start: number; end: number };
};

export type Progress = { pct: number; minutes?: number };

export type Wait = {
  id: string;
  task: string;
  reason: string;
  detail: string;
  from: number;
  until: number;
  lost: number;
  closed?: number;
};

export type LogEntry = { id: string; who: string; text: string; reason?: string };

export type Plan = {
  orders: Order[];
  opps: Opp[];
  tasks: Task[];
  /** Plan original, para medir contra él aunque se reprograme (RN-13). */
  baseline: Task[];
  progress: Record<string, Progress>;
  waits: Wait[];
  /** Personas presentes, solo donde difieren de la plantilla: «area-dia». */
  present: Record<string, number>;
  /** Minutos extra aprobados por área y día. No suben la capacidad normal. */
  overtime: Record<string, number>;
  log: LogEntry[];
};
