import assert from "node:assert/strict";
import { test } from "node:test";

import { clockAt, DAYS, NOW, workedUntil } from "./calendar.ts";
import { parseMinutes } from "./format.ts";
import { checkRows, parseRows, totalMinutes } from "./paste.ts";
import { capacity, duration, earned, loadOf, overdue, overloads, pctOf, score, slotLabel, timetable } from "./plan.ts";
import { AREAS, samplePlan } from "./sample.ts";
import { sheetCsv, sheetRows, sheetText } from "./sheet.ts";
import { applySimulation, fitNew, simulate, type Mode } from "./simulate.ts";
import type { Plan, Task } from "./types.ts";

const from = { day: 2, clock: 480 };
const total = (tasks: Task[]) => tasks.reduce((n, t) => n + t.minutes, 0);
const byRoot = (tasks: Task[]) => {
  const map = new Map<string, number>();
  for (const t of tasks) map.set(t.root, (map.get(t.root) ?? 0) + t.minutes);
  return map;
};

test("rn09: 48 horas por persona y semana, sin domingo", () => {
  assert.equal(DAYS.slice(0, 6).reduce((n, d) => n + d.minutes, 0), 48 * 60);
  assert.equal(DAYS[6].iso, "2026-12-07");
  assert.equal(workedUntil(1, 15 * 60 + 40), 400);
  assert.equal(workedUntil(1, 13 * 60 + 30), 300);
  assert.equal(clockAt(300), "13:00");
  assert.equal(clockAt(300, true), "14:00");
});

test("rn01: más personas acortan por unidad, no por lote", () => {
  assert.equal(duration({ minutes: 100, people: 3 }), 34);
  assert.equal(duration({ minutes: 100, people: 3, perBatch: true }), 100);
  assert.equal(duration({ minutes: 100, people: 0 }), null);
});

test("rf04: el ejemplo tiene una sola sobrecarga, Pintura el jueves", () => {
  const found = overloads(samplePlan());
  assert.deepEqual(found.map((o) => [o.area, o.day, o.load.load, o.load.capacity]), [["pin", 3, 29 * 60, 18 * 60]]);
});

test("rf18: menos presentes un día no cambian los demás", () => {
  const plan = { ...samplePlan(), present: { "pin-2": 1 } };
  assert.equal(capacity(plan, "pin", 2), 540);
  assert.equal(capacity(plan, "pin", 1), 1080);
});

test("rn09: las horas extra cubren el exceso sin subir la capacidad", () => {
  const plan = { ...samplePlan(), overtime: { "pin-3": 660 } };
  const load = loadOf(plan, "pin", 3);
  assert.equal(load.capacity, 1080);
  assert.equal(load.over, 0);
});

test("rf08: atrasadas son las que debían terminar y no están al 100 %", () => {
  const plan = samplePlan();
  const list = overdue(plan);
  assert.ok(list.length >= 4 && list.length <= 8, `hay ${list.length}`);
  assert.ok(list.every(({ task }) => pctOf(plan, task.id) < 100 && task.day <= NOW.day));
});

test("rf16: el cumplimiento cambia con lo que se mide y con el plan de referencia", () => {
  const plan = samplePlan();
  const base = score(plan, () => true);
  assert.ok(base.spi! > 0.8 && base.spi! < 1);
  const lateId = overdue(plan)[0].task.id;
  const better = { ...plan, progress: { ...plan.progress, [lateId]: { pct: 100 } } };
  assert.ok(score(better, () => true).spi! > base.spi!);
  assert.notEqual(score(plan, () => true, "original", "minutos").earned, base.earned);
});

for (const mode of ["extra", "primero", "fecha"] as Mode[]) {
  for (const opp of ["OPP-0208", "OPP-0205", "OPP-0211", "OPP-0206"]) {
    test(`rf05: ${mode} con ${opp} conserva el trabajo y no pasa la capacidad`, () => {
      const plan = samplePlan();
      const sim = simulate(plan, { opp, from, mode, overtimePerPerson: 150 });
      assert.equal(sim.unplaced, 0);
      assert.deepEqual(byRoot(sim.tasks), byRoot([...plan.tasks].sort((a, b) => a.day - b.day || a.seq - b.seq)));
      assert.equal(new Set(sim.tasks.map((t) => t.id)).size, sim.tasks.length, "ids repetidos");
      const after = applySimulation(plan, sim);
      for (const area of AREAS) {
        for (const day of DAYS.slice(from.day)) assert.equal(loadOf(after, area.id, day.id).over, 0, `${area.id} ${day.id}`);
      }
      if (mode !== "extra") assert.equal(sim.addedOvertime, 0);
      /* RN-13: lo hecho sigue contando lo mismo. */
      assert.ok(Math.abs(score(after, () => true).earned - score(plan, () => true).earned) < plan.tasks.length);
    });
  }
}

test("rn05: el urgente llega a su fecha y los pasos siguen el orden de la ruta", () => {
  const plan = samplePlan();
  const sim = simulate(plan, { opp: "OPP-0208", from, mode: "primero", overtimePerPerson: 0 });
  assert.equal(sim.finishes.find((f) => f.opp === "OPP-0208")!.late, false);
  const own = sim.tasks.filter((t) => t.opp === "OPP-0208").sort((a, b) => a.seq - b.seq || a.day - b.day);
  assert.ok(own.filter((t) => t.day >= 2).every((t, i, list) => i === 0 || list[i - 1].day <= t.day));
});

test("rn04: lo que está en espera no se mueve solo", () => {
  const plan = samplePlan();
  const held = plan.waits.map((w) => w.task);
  const sim = simulate(plan, { opp: "OPP-0210", from, mode: "primero", overtimePerPerson: 0 });
  for (const id of held) assert.equal(sim.tasks.find((t) => t.id === id)!.day, plan.tasks.find((t) => t.id === id)!.day);
});

test("rn13: a mitad del día lo anterior a la hora elegida se queda", () => {
  const plan = samplePlan();
  const sim = simulate(plan, { opp: "OPP-0208", from: { day: 2, clock: 14 * 60 }, mode: "primero", overtimePerPerson: 0 });
  const after = applySimulation(plan, sim);
  assert.ok(sim.tasks.filter((t) => t.day === 2 && t.area === "pin").length > 0);
  assert.equal(loadOf(after, "pin", 2).over, 0);
  assert.equal(sim.unplaced, 0);
});

test("rn13: reprogramar dos veces seguidas conserva el trabajo", () => {
  let plan: Plan = samplePlan();
  for (const opp of ["OPP-0208", "OPP-0205"]) {
    plan = applySimulation(plan, simulate(plan, { opp, from, mode: "primero", overtimePerPerson: 0 }));
    assert.equal(new Set(plan.tasks.map((t) => t.id)).size, plan.tasks.length);
  }
  assert.equal(total(plan.tasks), total(plan.baseline));
});

test("rn11: un pedido nuevo usa huecos libres y no crea sobrecargas", () => {
  const plan = samplePlan();
  const task = (id: string, area: Task["area"], minutes: number, seq: number): Task =>
    ({ id, root: id, opp: "OPP-0300", area, day: 0, minutes, people: 1, name: "x", seq });
  const { tasks, unplaced } = fitNew(plan, [task("n1", "met", 600, 0), task("n2", "pin", 500, 1)], from);
  assert.equal(unplaced, 0);
  assert.equal(total(tasks), 1100);
  const next = { ...plan, tasks: [...plan.tasks, ...tasks] };
  assert.deepEqual(overloads(next).map((o) => o.area + o.day), overloads(plan).map((o) => o.area + o.day));
  assert.ok(tasks.every((t) => t.root === "n1" || t.root === "n2"));
});

test("horario: nadie hace dos actividades a la vez en un área de una persona", () => {
  const plan = samplePlan();
  const slots = timetable(plan);
  const day = plan.tasks.filter((t) => t.area === "imp" && t.day === 1).map((t) => slots.get(t.id)!);
  assert.ok(day.every((s, i) => i === 0 || s.start >= day[i - 1].end));
});

test("rf19: minutos reales", () => {
  for (const [text, value] of [["45", 45], ["12,5", 12.5], ["12.5", 12.5], ["1:30", 90], [" 0:05 ", 5]] as const) {
    assert.equal(parseMinutes(text), value);
  }
  for (const text of ["", "1:75", "dos", "-4", "1:3", "12,5,1"]) assert.equal(parseMinutes(text), null, text);
});

const lines = [{ opp: "OPP-1", product: "Poste 3 m", qty: 10 }, { opp: "OPP-2", product: "Hito", qty: 40 }];

test("rf03: señala la línea y el dato de cada error, con su corrección", () => {
  const text = [
    "OPP\tProducto\tCant.\tÁrea\tActividad\tMin\tTipo",
    "OPP-1\tPoste 3 m\t10\tPINTURA\tBase\t15\tunidad",
    "\tHito\t40\tCONCRETO\tVaciado\t12\tunidad",
    "OPP-1\tPoste 3 m\t12\tCARP_METALICA\tCorte\t20\tunidad",
    "",
    "OPP-1\tPoste 3 m\t10\tPINTURA 2\tBase\t15\tLote",
  ].join("\r\n");
  const rows = checkRows(parseRows(text.replace("OPP\t", "O.P.P.\t")), lines);
  assert.deepEqual(rows.map((r) => [r.row.line, r.problems.map((p) => [p.field, p.fix])]), [
    [2, []],
    [3, [["opp", "OPP-2"]]],
    [4, [["qty", "10"]]],
    [6, [["area", "Pintura"]]],
  ]);
});

test("rf03: rechaza filas incompletas y órdenes ajenas", () => {
  const [row] = checkRows(parseRows("OPP-9\tX\t1\t\t\t0\tcaja"), lines);
  assert.deepEqual(row.problems.map((p) => p.field), ["opp", "area", "name", "minutes", "kind"]);
});

test("rn01: por lote el total no depende de la cantidad", () => {
  const [unit, batch] = parseRows("a\tb\t10\tc\td\t15\tunidad\na\tb\t10\tc\td\t15\tlote");
  assert.equal(totalMinutes(unit, 10), 150);
  assert.equal(totalMinutes(batch, 10), 15);
  assert.equal(totalMinutes(batch, 99), 15);
});

test("rf05: con horas extra se mueven menos actividades de otros que sin ellas", () => {
  const plan = samplePlan();
  const others = (mode: Mode) =>
    simulate(plan, { opp: "OPP-0208", from, mode, overtimePerPerson: 150 }).changes.filter((c) => c.task.opp !== "OPP-0208" && !c.overdue).length;
  assert.ok(others("extra") < others("primero"), `${others("extra")} y ${others("primero")}`);
});

test("rf17: la hoja, el mensaje y el Excel coinciden en orden, actividad y duración", () => {
  const rows = sheetRows(samplePlan(), 2);
  assert.ok(rows.length > 15);
  const csv = sheetCsv(rows).split("\r\n").slice(1).map((l) => l.slice(1, -1).split('";"'));
  const text = sheetText(rows, 2).split("\n").filter((l) => l.includes("OPP-"));
  assert.equal(text.length, rows.length);
  rows.forEach((row, i) => {
    assert.deepEqual([csv[i][1], csv[i][2], csv[i][6]], [row.opp, row.name, String(row.minutes ?? "")]);
    assert.ok(text[i].includes(`${row.opp}`) && text[i].includes(row.name) && text[i].startsWith(row.time));
    if (row.minutes !== null) assert.ok(text[i].endsWith(`${row.minutes} min`));
  });
});

test("rf20: el Excel no ejecuta fórmulas escritas en un pedido", () => {
  const [row] = sheetRows(samplePlan(), 2);
  assert.ok(sheetCsv([{ ...row, name: '=HYPERLINK("x")' }]).includes(`"'=HYPERLINK(""x"")"`));
});

test("rn09: lo que empieza en el turno y no cabe entero se dice, sin inventar una hora de fin", () => {
  assert.equal(slotLabel({ start: 270, end: 690 }, 2), "Desde 12:30, no termina");
  assert.equal(slotLabel({ start: 0, end: 210 }, 2), "08:00 a 11:30");
});

const reschedule = (plan: Plan, opp: string, mode: Mode = "primero", at = from) =>
  applySimulation(plan, simulate(plan, { opp, from: at, mode, overtimePerPerson: 150 }));

test("rn13: reprogramar desde mañana no cambia el horario ni los atrasos de hoy", () => {
  const plan = samplePlan();
  const before = timetable(plan);
  const lateBefore = new Set(overdue(plan).map((o) => o.task.id));
  for (const mode of ["primero", "extra", "fecha"] as const) {
    const next = reschedule(plan, "OPP-0208", mode);
    const after = timetable(next);
    for (const t of next.tasks.filter((t) => t.day <= NOW.day)) assert.deepEqual(after.get(t.id), before.get(t.id), t.id);
    assert.ok(overdue(next).every((o) => lateBefore.has(o.task.id)));
  }
});

test("rn13: reprogramar varias veces no repite identificadores ni inventa trabajo", () => {
  let plan = samplePlan();
  const work = total(plan.tasks);
  for (const [i, opp] of ["OPP-0205", "OPP-0208", "OPP-0205", "OPP-0203"].entries()) {
    plan = reschedule(plan, opp);
    const done = plan.tasks.find((t) => t.day === NOW.day && pctOf(plan, t.id) === 100 && t.minutes > 100 + i)!;
    plan = { ...plan, progress: { ...plan.progress, [done.id]: { pct: 50 } } };
    assert.equal(new Set(plan.tasks.map((t) => t.id)).size, plan.tasks.length);
    assert.equal(total(plan.tasks), work);
  }
});

test("rn13: a última hora del día no queda trabajo de cero minutos sin sitio", () => {
  const sim = simulate(samplePlan(), { opp: "OPP-0205", from: { day: 5, clock: 12 * 60 }, mode: "fecha", overtimePerPerson: 0 });
  assert.ok(sim.changes.every((c) => c.to.length > 0));
  assert.ok(sim.tasks.every((t) => t.minutes > 0));
});

test("rf17: una actividad partida en varios días no repite la cantidad completa", () => {
  const plan = reschedule(samplePlan(), "OPP-0208");
  const rows = [2, 3].flatMap((d) => sheetRows(plan, d)).filter((r) => r.opp === "OPP-0208" && r.name.startsWith("Base y franjas"));
  assert.deepEqual(rows.map((r) => [r.name, r.qty]), [["Base y franjas, parte 1 de 2", "de 20"], ["Base y franjas, parte 2 de 2", "de 20"]]);
});

test("rn01: los minutos reales son de reloj y cuentan por cada persona, salvo por lote", () => {
  const plan = samplePlan();
  const task = { ...plan.tasks[0], minutes: 600, people: 2, perBatch: undefined };
  const real = { ...plan, progress: { [task.id]: { pct: 100, minutes: 300 } } };
  assert.equal(earned(real, task, "minutos"), 600);
  assert.equal(earned(real, { ...task, perBatch: true }, "minutos"), 300);
});

test("rf03: un área con nombre de función de JavaScript es un error, no un fallo", () => {
  const [row] = checkRows(parseRows("OPP-1\tX\t1\tConstructor\tY\t5\tunidad"), [{ opp: "OPP-1", product: "X", qty: 1 }]);
  assert.ok(row.problems.some((p) => p.field === "area"));
});
