import type { Area, AreaId, Family, FamilyId, Settings, WaitReason } from "./types.ts";

/** Áreas, rutas, motivos y valores: los guarda el servidor y llegan con cada plan, igual que el calendario. */
export type Reference = { areas: Area[]; families: Record<FamilyId, Family>; reasons: WaitReason[]; settings: Settings };

export let AREAS: Area[] = [];
/** Rutas provisionales por familia (pregunta 2). */
export let FAMILIES: Record<FamilyId, Family> = {};
export let WAIT_REASONS: WaitReason[] = [];
/** Lo que falta acordar con la persona cliente: preguntas 5, 19 y 22. */
export let SETTINGS: Settings = { overtimePerPerson: 0, against: "original", measure: "avance", onTrack: 1, atRisk: 1 };

export function setReference(reference: Reference) {
  AREAS = reference.areas;
  FAMILIES = reference.families;
  WAIT_REASONS = reference.reasons;
  SETTINGS = reference.settings;
}

export const areaOf = (id: AreaId) => AREAS.find((area) => area.id === id)!;
export const reasonId = (name: string) => WAIT_REASONS.find((r) => r.name === name)?.id ?? null;

const ORDER_COLORS = ["#6B6B69", "#1F5FBF", "#7A45C4", "#0E7C70", "#C2410C", "#8A5A2B", "#B0287A", "#4A7A1E"];
export const orderColor = (i: number) => ORDER_COLORS[i % ORDER_COLORS.length];
