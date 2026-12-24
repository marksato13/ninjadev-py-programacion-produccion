import assert from "node:assert/strict";
import { test } from "node:test";

import { fold, plantClock, safeReturn, skyAt } from "./portal.ts";
import { samplePlan } from "./sample.ts";
import { isPlan } from "./plan.ts";

test("el cielo cambia con la hora de la planta", () => {
  assert.deepEqual([4 * 60, 7 * 60, 12 * 60, 18 * 60 + 30].map(skyAt), ["noche", "manana", "tarde", "noche"]);
  assert.equal(plantClock(new Date("2026-12-01T13:05:00Z")), 8 * 60 + 5);
  assert.equal(plantClock(new Date("2026-12-01T05:00:00Z")), 0);
});

test("tras entrar solo se vuelve a una pantalla propia", () => {
  assert.equal(safeReturn("/reprogramar?opp=OPP-0208"), "/reprogramar?opp=OPP-0208");
  for (const bad of ["//otra.web/", "/\\otra.web", "https://otra.web/", "/no-existe", "javascript:alert(1)", "", null, ["/hoja"]]) assert.equal(safeReturn(bad), "/");
});

test("buscar no distingue tildes ni mayúsculas", () => assert.equal(fold("Señal en FIBRA"), "senal en fibra"));

test("un guardado dañado no se acepta como plan", () => {
  assert.equal(isPlan(samplePlan()), true);
  assert.equal(isPlan(JSON.parse(JSON.stringify(samplePlan()))), true);
  for (const bad of [null, 3, "x", [], {}, { ...samplePlan(), waits: undefined }, { ...samplePlan(), progress: null }, { ...samplePlan(), opps: [] }]) assert.equal(isPlan(bad), false);
});
