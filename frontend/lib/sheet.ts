import { DAYS } from "./calendar.ts";
import { duration, openWait, slotLabel, tasksIn, timetable } from "./plan.ts";
import { AREAS } from "./sample.ts";
import type { AreaId, Plan } from "./types.ts";

export type SheetRow = { id: string; area: AreaId; opp: string; high: boolean; name: string; qty: string; people: number; time: string; minutes: number | null; wait: string | null };

/** Una sola lista para la hoja impresa, el mensaje y el Excel: así coinciden (RF-17). */
export function sheetRows(plan: Plan, day: number, area = ""): SheetRow[] {
  const slots = timetable(plan);
  return AREAS.filter((a) => !area || a.id === area).flatMap((a) =>
    tasksIn(plan.tasks, a.id, day)
      .toSorted((x, y) => slots.get(x.id)!.start - slots.get(y.id)!.start)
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
          time: wait ? "En espera" : t.people ? slotLabel(slots.get(t.id)!, day) : "Sin asignar",
        };
      }),
  );
}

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

export function sheetCsv(rows: SheetRow[]): string {
  const head = ["Área", "O.P.P.", "Actividad", "Horario", "Cantidad", "Personas", "Minutos previstos", "Hecho (u)", "Minutos reales", "Motivo de espera", "Observaciones"];
  const body = rows.map((r) => [areaName(r.area), r.opp, r.name, r.time, r.qty, r.people, r.minutes ?? "", "", "", r.wait ?? "", ""]);
  return "\uFEFF" + [head, ...body].map((line) => line.map(safe).join(";")).join("\r\n");
}
