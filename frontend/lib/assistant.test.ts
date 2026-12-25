import assert from "node:assert/strict";
import { test } from "node:test";

import { reply, understand, type Intent } from "./assistant.ts";
import { samplePlan } from "./fixture.ts";
import { overdue, pctOf } from "./plan.ts";

const plan = samplePlan();
const kind = (text: string) => understand(text, plan).kind;

test("asistente: las preguntas de cada día se entienden con o sin tildes", () => {
  const cases: [string, Intent["kind"]][] = [
    ["¿Qué está atrasado?", "atender"], ["que hay que atender hoy", "atender"], ["¿Dónde hay espacio?", "espacio"],
    ["¿Cómo va la semana?", "semana"], ["actividades en espera", "esperas"], ["¿Qué falta material?", "esperas"],
    ["qué toca mañana en pintura", "trabajo"], ["prepara la hoja", "preparar"], ["prepárame el resumen de la semana", "preparar"],
    ["quiero registrar un pedido", "pedido-nuevo"], ["hola", "ayuda"], ["¿cuál es la capital de Francia?", "nada"],
  ];
  for (const [text, wanted] of cases) assert.equal(kind(text), wanted, text);
});

test("asistente: una O.P.P. se reconoce por su código, su número o su pedido", () => {
  const { id, order } = plan.opps[0];
  const number = id.split("-")[1];
  for (const text of [`¿Cuándo termina ${id}?`, `cuando termina la ${id.toLowerCase().replace("-", " ")}`, `como va la ${number}`]) {
    assert.deepEqual(understand(text, plan), { kind: "orden", opps: [id] }, text);
  }
  assert.deepEqual(understand(`¿cómo va ${order}?`, plan), { kind: "orden", opps: plan.opps.filter((o) => o.order === order).map((o) => o.id) });
  assert.deepEqual(understand("¿cuándo termina OPP-9999?", plan), { kind: "no-existe", code: "OPP-9999" });
  assert.equal(reply({ kind: "orden", opps: [id] }, plan).items![0].opp, id);
});

test("asistente: anotar avance nunca adivina la actividad y siempre espera la confirmación", () => {
  const { task } = overdue(plan)[0];
  const intent = understand(`anota 80 % en ${task.opp}`, plan);
  assert.equal(intent.kind, "avance");
  const own = plan.tasks.filter((t) => t.opp === task.opp && pctOf(plan, t.id) < 100);
  const answer = reply(intent, plan);
  if (own.length > 1) {
    assert.equal(answer.actions, undefined);
    assert.equal(answer.next!.length, own.length);
  }
  const exact = reply({ kind: "avance", opp: task.opp, pct: 80, words: "", task: task.id }, plan);
  assert.deepEqual(exact.actions!.map((a) => a.send), [{ method: "PUT", path: `/blocks/${task.id}/progress`, body: { pct: 80 } }]);
  assert.equal(reply({ kind: "avance", opp: task.opp, pct: 180, words: "" }, plan).actions, undefined);
  assert.equal(kind("anota 80 %"), "avance-incompleto");
});

test("asistente: una pregunta no se confunde con un encargo", () => {
  const { id } = plan.opps[0];
  assert.equal(kind(`¿ya está terminada la ${id}?`), "orden");
  assert.equal(kind("todavía no llegó el material"), "esperas");
  assert.equal(kind(`¿${id} está al 80 %?`), "orden");
});

test("asistente: cerrar una espera ofrece solo las abiertas", () => {
  const open = plan.waits.filter((w) => w.closed === null);
  assert.ok(open.length);
  assert.equal(kind("ya llegó el material"), "resolver");
  assert.deepEqual(reply({ kind: "resolver", opps: [] }, plan).actions!.map((a) => a.send.path), open.map((w) => `/waits/${w.id}/close`));
  const none = plan.opps.find((o) => !open.some((w) => plan.tasks.find((t) => t.id === w.task)!.opp === o.id))!;
  assert.equal(reply({ kind: "resolver", opps: [none.id] }, plan).actions, undefined);
});

test("rnf01: ninguna respuesta queda vacía ni enseña un valor roto", () => {
  const intents: Intent[] = [
    { kind: "ayuda" }, { kind: "atender" }, { kind: "esperas" }, { kind: "semana" }, { kind: "pedido-nuevo" }, { kind: "nada" }, { kind: "avance-incompleto" },
    { kind: "espacio", area: null }, { kind: "espacio", area: "pin" }, { kind: "trabajo", day: "hoy", area: null }, { kind: "trabajo", day: "siguiente", area: "pin" },
    { kind: "orden", opps: plan.opps.map((o) => o.id) }, { kind: "preparar", paper: "hoja" }, { kind: "preparar", paper: "riesgos" }, { kind: "preparar", paper: "semana" },
  ];
  for (const intent of intents) {
    const text = JSON.stringify(reply(intent, plan));
    assert.ok(text.length > 20 && !/undefined|NaN|\[object|Infinity/.test(text), `${intent.kind}: ${text}`);
  }
});
