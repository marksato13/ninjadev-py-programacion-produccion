export type AreaId = string;
export type FamilyId = string;
export type Priority = "normal" | "alta";

/** `people` es la plantilla de hoy. */
export type Area = { id: AreaId; name: string; people: number };
export type Family = { name: string; route: AreaId[] };
export type WaitReason = { id: number; name: string; needsDetail: boolean };
/** Qué alimenta el cumplimiento sigue abierto (pregunta 22). */
export type Measure = "avance" | "minutos";
/** Con qué plan se compara sigue abierto (pregunta 19). */
export type Against = "original" | "vigente";
export type Settings = { overtimePerPerson: number; against: Against; measure: Measure; onTrack: number; atRisk: number };

export type Order = { id: string; priority: Priority; color: string; quote: string; customer: string };

export type OppState = "pendiente" | "en_proceso" | "culminado" | "entregado";
export type Opp = {
  id: string;
  order: string;
  product: string;
  qty: number;
  family: FamilyId;
  /** RN-08. Lo calcula el servidor. */
  state: OppState;
  /** Fechas ISO: la del pedido y la que fija planificación. */
  commercial: string;
  planned: string;
  /** Entregas parciales a almacén (RF-14). */
  deliveries: { day: string; qty: number }[];
  /** Unidades terminadas según el avance. Lo calcula el servidor: hasta ahí se entrega sin autorización. */
  finished: number;
};

/** Minutos de turno desde la apertura. */
export type Slot = { start: number; end: number };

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
  perBatch: boolean;
  lot: string;
  units: number | null;
  /** Horario dentro del día. Lo calcula el servidor. */
  slot: Slot;
};

export type Progress = { pct: number; minutes?: number };

export type Wait = {
  id: number;
  task: string;
  reason: string;
  detail: string;
  /** Fechas ISO. */
  until: string;
  closed: string | null;
  /** Minutos de turno perdidos (RN-04). Se sabe al cerrarla. */
  lost: number | null;
};

export type LogEntry = { id: number; who: string; text: string; reason: string };

export type Plan = {
  orders: Order[];
  opps: Opp[];
  tasks: Task[];
  /** Plan original, para medir contra él aunque se reprograme (RN-13). */
  baseline: Task[];
  progress: Record<string, Progress>;
  waits: Wait[];
  /** Plantilla de cada área y día, según su vigencia (RN-10): «area-dia». */
  staff: Record<string, number>;
  /** Personas presentes, solo donde difieren de la plantilla. */
  present: Record<string, number>;
  /** Minutos extra aprobados por área y día. No suben la capacidad normal. */
  overtime: Record<string, number>;
  log: LogEntry[];
};
