import assert from "node:assert/strict";
import { test } from "node:test";

import { strFromU8, unzipSync } from "fflate";
import type { Row } from "write-excel-file/universal-single-thread";

import { toSimulations } from "./api.ts";
import { clockAt, DAYS, NEXT, nextName, NOW, setCalendar, shiftHours, shiftText, workedUntil } from "./calendar.ts";
import { photo, samplePlan } from "./fixture.ts";
import { index, parseMinutes } from "./format.ts";
import { checkRows, parseRows } from "./paste.ts";
import { capacity, duration, earned, loadOf, oppStatus, overdue, overloads, pctOf, slotLabel, weekScore } from "./plan.ts";
import { AREAS } from "./reference.ts";
import { sheetRows, sheetText } from "./sheet.ts";
import { dayBook, programBook, writeBook } from "./workbook.ts";

samplePlan();

const values = (rows: Row[]) => rows.map((r) => r.map((c) => (c && typeof c === "object" && "value" in c ? c.value : undefined)));

test("rn09: 48 horas por persona y semana, sin domingo", () => {
  assert.equal(DAYS.slice(0, 6).reduce((n, d) => n + d.minutes, 0), 48 * 60);
  assert.equal(DAYS[6].iso, "2026-12-07");
  assert.equal(workedUntil(1, 15 * 60 + 40), 400);
  assert.equal(workedUntil(1, 13 * 60 + 30), 300);
  assert.equal(clockAt(300, 1), "13:00");
  assert.equal(clockAt(300, 1, true), "14:00");
});

test("rn01: más personas acortan por unidad, no por lote", () => {
  assert.equal(duration({ minutes: 100, people: 3, perBatch: false }), 34);
  assert.equal(duration({ minutes: 100, people: 3, perBatch: true }), 100);
  assert.equal(duration({ minutes: 100, people: 0, perBatch: false }), null);
});

test("rf04: el ejemplo tiene una sola sobrecarga, Pintura el jueves", () => {
  const found = overloads(samplePlan());
  assert.deepEqual(found.map((o) => [o.area, o.day, o.load.load, o.load.capacity]), [["pin", 3, 29 * 60, 18 * 60]]);
});

test("rf18: lo anotado para un día que ya no se trabaja no pasa al siguiente", () => {
  const closed = { area: "pin" as const, day: "2026-12-13", value: 0 }; // domingo
  const plan = samplePlan((api) => { api.present = [closed]; api.overtime = [{ ...closed, value: 60 }]; });
  assert.deepEqual([plan.present, plan.overtime], [{}, {}]);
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
  const base = weekScore(plan);
  assert.ok(base.spi! > 0.8 && base.spi! < 1);
  const lateId = overdue(plan)[0].task.id;
  const better = { ...plan, progress: { ...plan.progress, [lateId]: { pct: 100 } } };
  assert.ok(weekScore(better).spi! > base.spi!);
  assert.notEqual(weekScore(plan, "original", "minutos").earned, base.earned);
});

test("rf09 y rf16: el correo dice lo mismo que las pantallas (backend/tests/api/test_correo.py)", () => {
  const plan = samplePlan();
  const week = weekScore(plan);
  assert.deepEqual([index(week.spi!), Math.round(week.done * 100), Math.round(week.due * 100), overdue(plan).length], ["0,91", 36, 39, 5]);
  const status = (text: string) => plan.opps.filter((o) => oppStatus(plan, o).text === text).map((o) => o.id);
  assert.deepEqual(["No llega a su fecha", "No cabe", "En espera", "Atrasado", "En riesgo"].map(status), [
    [], ["OPP-0203", "OPP-0208", "OPP-0212"], ["OPP-0210", "OPP-0211"], ["OPP-0202", "OPP-0205"], [],
  ]);
});

test("horario: nadie hace dos actividades a la vez en un área de una persona", () => {
  const slots = samplePlan().tasks.filter((t) => t.area === "imp" && t.day === 1).map((t) => t.slot).sort((a, b) => a.start - b.start);
  assert.ok(slots.length > 1 && slots.every((s, i) => i === 0 || s.start >= slots[i - 1].end));
});

test("rf05: cada salida del servidor conserva el trabajo y no pasa la capacidad", () => {
  const plan = samplePlan();
  const total = (tasks: typeof plan.tasks) => tasks.reduce((n, t) => n + t.minutes, 0);
  const { sims } = toSimulations(photo.simulations, plan, DAYS);
  for (const [mode, sim] of Object.entries(sims)) {
    assert.equal(total(sim.tasks), total(plan.tasks), mode);
    assert.ok(sim.changes.length > 0 && sim.changes.every((c) => c.to.length > 0), mode);
    const after = { ...plan, tasks: sim.tasks, overtime: sim.overtime };
    for (const area of AREAS) for (const day of DAYS.slice(NEXT)) assert.equal(loadOf(after, area.id, day.id).over, 0, `${mode} ${area.id} ${day.iso}`);
  }
  assert.equal(sims.primero.finishes.find((f) => f.opp === "OPP-0208")!.late, false);
});

test("el día siguiente se llama «Mañana» solo si lo es", () => {
  samplePlan();
  assert.equal(nextName(), "Mañana");
  setCalendar({ days: DAYS, now: { day: 5, clock: 600 } });
  assert.equal(DAYS[NEXT].name, "Lunes");
  assert.equal(nextName(), "Próximo día");
  samplePlan();
});

test("rn09: el horario impreso y las horas a elegir salen del calendario del servidor", () => {
  samplePlan();
  assert.equal(shiftText(1), "de 08:00 a 18:00, refrigerio de 13:00 a 14:00");
  assert.equal(shiftText(5), "de 08:00 a 12:00");
  assert.deepEqual(shiftHours(5), [480, 540, 600, 660]);
  assert.ok(!shiftHours(1).includes(13 * 60));
});

test("un domingo se puede ver el programa sin dividir entre cero", () => {
  const plan = samplePlan((api) => {
    const at = api.days.findIndex((d) => d.day > "2026-12-06");
    api.days.splice(at, 0, { day: "2026-12-06", week: 0, periods: [] });
    api.now = { day: "2026-12-06", clock: 600 };
  });
  assert.equal(DAYS[NOW.day].minutes, 0);
  assert.equal(DAYS[NEXT].iso, "2026-12-07");
  assert.ok(Number.isFinite(weekScore(plan).spi!));
  assert.equal(shiftText(NOW.day), "sin turno");
  samplePlan();
});

test("rn08 y rn12: una O.P.P. entregada no aparece atrasada aunque falte anotar su avance", () => {
  const plan = samplePlan();
  const { task } = overdue(plan)[0];
  const gone = { ...plan, opps: plan.opps.map((o) => (o.id === task.opp ? { ...o, state: "entregado" as const } : o)) };
  assert.ok(overdue(gone).every((o) => o.task.opp !== task.opp));
  assert.deepEqual(oppStatus(gone, gone.opps.find((o) => o.id === task.opp)!), { tone: "ok", text: "Entregado" });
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

test("rf17: la hoja, el mensaje y el Excel coinciden en orden, actividad y duración", () => {
  const rows = sheetRows(samplePlan(), 2);
  assert.ok(rows.length > 15);
  const book = dayBook(rows, 2);
  const excel = values(book.rows.slice(book.head, book.last)).filter((l) => l[2] !== undefined);
  assert.equal(excel.length, rows.length);
  const text = sheetText(rows, 2).split("\n").filter((l) => l.includes("OPP-"));
  assert.equal(text.length, rows.length);
  rows.forEach((row, i) => {
    assert.deepEqual([excel[i][0], excel[i][2], excel[i][5]], [row.opp, row.time, row.minutes ?? undefined]);
    assert.ok(String(excel[i][1]).startsWith(row.name));
    assert.ok(text[i].includes(`${row.opp}`) && text[i].includes(row.name) && text[i].startsWith(row.time));
    if (row.minutes !== null) assert.ok(text[i].endsWith(`${row.minutes} min`));
  });
});

test("rn09: lo que empieza en el turno y no cabe entero se dice, sin inventar una hora de fin", () => {
  assert.equal(slotLabel({ start: 270, end: 690 }, 2), "Desde 12:30, no termina");
  assert.equal(slotLabel({ start: 0, end: 210 }, 2), "08:00 a 11:30");
});

test("rf17: una actividad partida en varios días no repite la cantidad completa", () => {
  const before = samplePlan();
  const sim = toSimulations(photo.simulations, before, DAYS).sims.primero;
  const plan = { ...before, tasks: sim.tasks, overtime: sim.overtime };
  const rows = [2, 3].flatMap((d) => sheetRows(plan, d)).filter((r) => r.opp === "OPP-0208" && r.name.startsWith("Base y franjas"));
  assert.deepEqual(rows.map((r) => [r.name, r.qty]), [["Base y franjas, parte 1 de 2", "de 20"], ["Base y franjas, parte 2 de 2", "de 20"]]);
});

test("rn01: los minutos reales son de reloj y cuentan por cada persona, salvo por lote", () => {
  const plan = samplePlan();
  const task = { ...plan.tasks[0], minutes: 600, people: 2, perBatch: false };
  const real = { ...plan, progress: { [task.id]: { pct: 100, minutes: 300 } } };
  assert.equal(earned(real, task, "minutos"), 600);
  assert.equal(earned(real, { ...task, perBatch: true }, "minutos"), 300);
});

test("rf03: un área con nombre de función de JavaScript es un error, no un fallo", () => {
  const [row] = checkRows(parseRows("OPP-1\tX\t1\tConstructor\tY\t5\tunidad"), [{ opp: "OPP-1", product: "X", qty: 1 }]);
  assert.ok(row.problems.some((p) => p.field === "area"));
});

test("rf20: el Excel de la semana lleva una fila por actividad, con números que se pueden sumar", () => {
  const plan = samplePlan();
  const book = programBook(plan, [0, 1]);
  const items = values(book.rows.slice(book.head));
  assert.equal(items.length, plan.tasks.filter((t) => t.day < 2).length);
  assert.ok(items[0][0] instanceof Date);
  assert.equal((items[0][0] as Date).toISOString().slice(0, 10), "2026-11-30");
  assert.ok(items.some((l) => typeof l[9] === "number") && items.some((l) => l[10] === 1));
  assert.ok(book.rows.every((r) => r.length === book.widths.length));
});

const days = [...new Set(samplePlan().tasks.map((t) => t.day))].toSorted((a, b) => a - b);

test("rf17: se puede escribir el Excel de todos los días, también con esperas y sin nada", async () => {
  const plan = samplePlan();
  for (const day of days) assert.ok((await writeBook(dayBook(sheetRows(plan, day), day))).size > 1000);
  assert.ok((await writeBook(programBook({ ...plan, tasks: [] }, days))).size > 1000);
});

test("rf20: el Excel no ejecuta fórmulas escritas en un pedido", async () => {
  const plan = samplePlan();
  plan.opps = plan.opps.map((o) => ({ ...o, product: "=1+1" }));
  const files = unzipSync(new Uint8Array(await (await writeBook(programBook(plan, days))).arrayBuffer()));
  const sheet = strFromU8(files["xl/worksheets/sheet1.xml"]);
  assert.ok(!sheet.includes("<f>") && !sheet.includes("<f "));
  assert.ok(Object.values(files).some((f) => strFromU8(f).includes("=1+1")));
  assert.match(sheet, /fitToPage="1"/);
  assert.match(sheet, /<pageMargins left="0.4"/);
  assert.match(sheet, /<pageSetup [^>]*fitToHeight="0"/);
  assert.match(strFromU8(files["xl/workbook.xml"]), /_xlnm\.Print_Titles.*'Programa'!\$4:\$4/);
});
