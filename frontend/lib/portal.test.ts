import assert from "node:assert/strict";
import { test } from "node:test";

import { amount } from "./format.ts";
import { fold, plantClock, safeReturn, skyAt } from "./portal.ts";

test("el cielo cambia con la hora de la planta", () => {
  assert.deepEqual([4 * 60, 7 * 60, 12 * 60, 18 * 60 + 30].map(skyAt), ["noche", "manana", "tarde", "noche"]);
  assert.equal(plantClock(new Date("2026-12-01T13:05:00Z")), 8 * 60 + 5);
  assert.equal(plantClock(new Date("2026-12-01T05:00:00Z")), 0);
});

test("tras entrar solo se vuelve a una pantalla propia", () => {
  assert.equal(safeReturn("/sistema/reprogramar?opp=OPP-0208"), "/sistema/reprogramar?opp=OPP-0208");
  for (const bad of ["//otra.web/", "/\\otra.web", "https://otra.web/", "/no-existe", "javascript:alert(1)", "/sistema/../acceso", "/sistemas", "", null, ["/sistema/hoja"]]) assert.equal(safeReturn(bad), "/sistema");
});

test("buscar no distingue tildes ni mayúsculas", () => assert.equal(fold("Señal en FIBRA"), "senal en fibra"));

test("la unidad va en su número y los símbolos no cambian", () => {
  const text = (value: number, unit: string) => amount(value, unit).replace("\u00a0", " ");
  assert.deepEqual([text(1, "bolsa"), text(24, "bolsa"), text(3, "galón"), text(540, "unidad"), text(12.5, "kg"), text(0, "m²")], ["1 bolsa", "24 bolsas", "3 galones", "540 unidades", "12,5 kg", "0 m²"]);
});
