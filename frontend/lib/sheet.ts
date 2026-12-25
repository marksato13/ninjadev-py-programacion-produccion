import { DAYS } from "./calendar.ts";
import { duration, openWait, slotLabel, tasksIn } from "./plan.ts";
import { AREAS } from "./reference.ts";
import type { AreaId, Plan } from "./types.ts";

export type SheetRow = { id: string; area: AreaId; opp: string; high: boolean; name: string; qty: string; people: number; time: string; minutes: number | null; wait: string | null };

/** Una sola lista para la hoja impresa, el mensaje y el Excel: así coinciden (RF-17). */
export function sheetRows(plan: Plan, day: number, area = ""): SheetRow[] {
  return AREAS.filter((a) => !area || a.id === area).flatMap((a) =>
    tasksIn(plan.tasks, a.id, day)
      .toSorted((x, y) => x.slot.start - y.slot.start)
      .map((t) => {
        const opp = plan.opps.find((o) => o.id === t.opp)!;
        const wait = openWait(plan, t.id)?.reason ?? null;
        /* Una actividad partida en varios días no repite la cantidad: dice qué parte es y de cuántas unidades. */
        const parts = plan.tasks.filter((p) => p.root === t.root).toSorted((x, y) => x.day - y.day);
        const total = t.units ?? opp.qty;
        const part = parts.length > 1 ? `parte ${parts.indexOf(t) + 1} de ${parts.length}` : "";
        return {
          id: t.id, area: a.id, opp: t.opp, name: [t.name, t.lot, part].filter(Boolean).join(", "), wait,
          high: plan.orders.find((o) => o.id === opp.order)!.priority === "alta",
          qty: part ? `de ${total}` : String(total), people: t.people, minutes: wait ? null : duration(t),
          time: wait ? "En espera" : t.people ? slotLabel(t.slot, day) : "Sin asignar",
        };
      }),
  );
}

const csv = (table: (string | number)[][]) => "\uFEFF" + table.map((line) => line.map(safe).join(";")).join("\r\n");
const areaName = (id: AreaId) => AREAS.find((a) => a.id === id)!.name;

export function sheetText(rows: SheetRow[], day: number): string {
  const lines = [`Trabajo del ${DAYS[day].name.toLowerCase()} ${DAYS[day].date}`];
  let area = "";
  for (const row of rows) {
    if (row.area !== area) lines.push("", areaName((area = row.area) as AreaId).toUpperCase());
    lines.push(`${row.time}: ${row.opp}${row.high ? " (prioridad alta)" : ""}, ${row.name}, ${row.qty} u, ${row.people} pers.${row.minutes === null ? "" : `, ${row.minutes} min`}`);
  }
  return lines.join("\n");
}

/** Excel ejecuta como fórmula lo que empieza por estos signos, también desde un CSV. */
const safe = (value: string | number) => {
  const text = String(value);
  return `"${(/^[=+\-@\t\r]/.test(text) ? `'${text}` : text).replaceAll('"', '""')}"`;
};

/** RF-20: los días elegidos en una sola tabla, con lo planificado y las columnas de lo real. */
export function programCsv(plan: Plan, days: number[]): string {
  const head = ["Fecha", "Área", "Pedido", "O.P.P.", "Producto", "Actividad", "Horario", "Cantidad", "Personas", "Minutos previstos", "Avance %", "Minutos reales", "Motivo de espera", "Observaciones"];
  const opps = new Map(plan.opps.map((o) => [o.id, o]));
  const body = days.flatMap((day) => sheetRows(plan, day).map((r) => {
    const opp = opps.get(r.opp)!;
    const done = plan.progress[r.id];
    return [DAYS[day].iso, areaName(r.area), opp.order, r.opp, opp.product, r.name, r.time, r.qty, r.people, r.minutes ?? "", done?.pct ?? "", done?.minutes ?? "", r.wait ?? "", ""];
  }));
  return csv([head, ...body]);
}

export function sheetCsv(rows: SheetRow[]): string {
  const head = ["Área", "O.P.P.", "Actividad", "Horario", "Cantidad", "Personas", "Minutos previstos", "Hecho (u)", "Minutos reales", "Motivo de espera", "Observaciones"];
  const body = rows.map((r) => [areaName(r.area), r.opp, r.name, r.time, r.qty, r.people, r.minutes ?? "", "", "", r.wait ?? "", ""]);
  return csv([head, ...body]);
}
