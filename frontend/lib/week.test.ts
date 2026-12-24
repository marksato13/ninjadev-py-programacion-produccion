import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { test } from "node:test";

import { buildWeek, duration, type WeekData } from "./week.ts";

const sample: WeekData = JSON.parse(readFileSync(new URL("../data/sample-week.json", import.meta.url), "utf8"));

const small: WeekData = {
  today: "2027-01-05",
  days: [
    { date: "2027-01-04", minutesPerPerson: 540 },
    { date: "2027-01-05", minutesPerPerson: 540 },
  ],
  areas: [{ name: "Pintura", people: 2 }, { name: "Ensamble", people: 1 }],
  orders: [
    { code: "OPP-1", product: "Muestra", quantity: 1, due: "2027-01-04", urgent: false },
    { code: "OPP-2", product: "Otra", quantity: 1, due: "2027-01-05", urgent: true },
  ],
  activities: [
    { id: "OPP-1-1", order: "OPP-1", area: "Pintura", name: "Base", people: 2 },
    { id: "OPP-2-1", order: "OPP-2", area: "Pintura", name: "Acabado", people: 1 },
  ],
  assignments: [
    { activity: "OPP-1-1", date: "2027-01-05", minutes: 60 },
    { activity: "OPP-1-1", date: "2027-01-04", minutes: 300 },
    { activity: "OPP-2-1", date: "2027-01-05", minutes: 90 },
  ],
  warnings: [],
};

test("test_rf01 cada área tiene una celda por día, también sin trabajo", () => {
  const week = buildWeek(small);
  assert.deepEqual(week.rows.map((row) => row.cells.length), [2, 2]);
  assert.deepEqual(week.rows[1].cells[0], { capacity: 540, tasks: [] });
  assert.equal(week.todayIndex, 1);
});

test("test_rn02 una actividad repartida indica su parte aunque llegue desordenada", () => {
  const [monday, tuesday] = buildWeek(small).rows[0].cells;
  assert.deepEqual([monday.tasks[0].part, monday.tasks[0].parts], [1, 2]);
  const second = tuesday.tasks.find((task) => task.order === "OPP-1")!;
  assert.deepEqual([second.part, second.parts], [2, 2]);
});

test("test_rn01 la carga multiplica la duración por las personas", () => {
  const cell = buildWeek(small).rows[0].cells[0];
  assert.equal(cell.tasks[0].load, 600);
  assert.equal(cell.capacity, 1080);
});

test("test_rn05 lo urgente va primero en la celda", () => {
  assert.equal(buildWeek(small).rows[0].cells[1].tasks[0].order, "OPP-2");
});

test("test_rn07 avisa del pedido que termina después de su entrega", () => {
  const week = buildWeek(small);
  assert.deepEqual(week.issues.map((issue) => issue.order), ["OPP-1"]);
  assert.equal(week.issues[0].text, "Se entrega el lunes 4 de enero y termina el martes 5 de enero.");
  assert.equal(week.rows[0].cells[0].tasks[0].late, false);
});

test("test_rn07 avisa de lo que no cabe en la semana", () => {
  const warnings = [{ code: "insufficient_capacity", activity: "OPP-2-1", minutes: 75 }];
  const issue = buildWeek({ ...small, warnings }).issues.find(({ order }) => order === "OPP-2")!;
  assert.match(issue.text, /no termina esta semana.*Acabado \(1 h 15 min\)/);
});

test("test_rn07 no da por tarde lo que se entrega después de esta semana", () => {
  const orders = small.orders.map((order) => ({ ...order, due: "2027-01-20" }));
  const warnings = [{ code: "insufficient_capacity", activity: "OPP-2-1", minutes: 75 }];
  assert.deepEqual(buildWeek({ ...small, orders, warnings }).issues, []);
});

test("test_rn07 el aviso lleva al día en que el pedido llega tarde", () => {
  assert.equal(buildWeek(small).issues[0].dayIndex, 1);
});

test("test_rf04 una dependencia circular no pasa por una semana libre", () => {
  const warnings = [{ code: "dependency_cycle", activity: null, minutes: null }];
  assert.equal(buildWeek({ ...small, assignments: [], warnings }).blocked, true);
  assert.equal(buildWeek(small).blocked, false);
});

test("el título nombra los dos meses, y los dos años, si la semana los cruza", () => {
  const title = (...dates: string[]) =>
    buildWeek({ ...small, assignments: [], days: dates.map((date) => ({ date, minutesPerPerson: 1 })) }).title;
  assert.equal(title("2027-01-04", "2027-01-09"), "Semana del 4 al 9 de enero de 2027");
  assert.equal(title("2027-02-22", "2027-03-01"), "Semana del 22 de febrero al 1 de marzo de 2027");
  assert.equal(title("2026-12-28", "2027-01-02"), "Semana del 28 de diciembre de 2026 al 2 de enero de 2027");
});

test("test_rf01 los datos de ejemplo no superan la capacidad de ningún día", () => {
  const week = buildWeek(sample);
  let shown = 0;
  for (const { cells } of week.rows) {
    for (const { capacity, tasks } of cells) {
      shown += tasks.length;
      assert.ok(tasks.reduce((sum, task) => sum + task.load, 0) <= capacity);
    }
  }
  assert.equal(shown, sample.assignments.length);
});

test("la duración se lee en horas y minutos", () => {
  assert.deepEqual([45, 60, 90].map(duration), ["45 min", "1 h", "1 h 30 min"]);
});
