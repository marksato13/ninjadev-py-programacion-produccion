/* Solo para pruebas: el programa de ejemplo tal como lo entrega la API (`backend/tests/api/test_foto.py`). */
import { readFileSync } from "node:fs";

import { toSnapshot, type ApiPlan } from "./api.ts";
import type { components } from "./api-types.ts";
import { setCalendar } from "./calendar.ts";
import { setReference } from "./reference.ts";
import type { Plan } from "./types.ts";

const file = readFileSync(new URL("./plan.fixture.json", import.meta.url), "utf8");
export const photo = JSON.parse(file) as { plan: ApiPlan; simulations: components["schemas"]["SimulationsOut"] };

/** Una copia nueva en cada llamada, con el calendario y las áreas ya puestos. */
export function samplePlan(change?: (api: ApiPlan) => void): Plan {
  const api = structuredClone(photo.plan);
  change?.(api);
  const snapshot = toSnapshot(api);
  setCalendar(snapshot.calendar);
  setReference(snapshot.reference);
  return snapshot.plan;
}
