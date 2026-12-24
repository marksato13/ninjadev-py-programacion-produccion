import { AREAS } from "./sample.ts";
import type { AreaId } from "./types.ts";

export type Line = { opp: string; product: string; qty: number };
export type Field = "opp" | "qty" | "area" | "name" | "minutes" | "kind";
export type Problem = { field: Field; text: string; fix?: string };
export type PastedRow = {
  /** Número de línea tal como se pegó. */
  line: number;
  opp: string; product: string; qty: string; area: string; name: string; minutes: string; kind: string;
};
export type CheckedRow = { row: PastedRow; problems: Problem[]; area?: AreaId };

const plain = (text: string) => text.normalize("NFD").replace(/\p{M}/gu, "").toLowerCase().replace(/[^a-z0-9]/g, "");
const ALIASES = new Map<string, AreaId>([
  ["carpmetalica", "met"], ["carpinteriametalica", "met"], ["carpmadera", "mad"], ["carpinteriademadera", "mad"], ["fibra", "fib"], ["embalaje", "gen"],
]);

export function findArea(text: string): AreaId | undefined {
  const key = plain(text);
  return AREAS.find((a) => plain(a.name) === key)?.id ?? ALIASES.get(key);
}

function suggestArea(text: string): string | undefined {
  const key = plain(text);
  if (key.length < 3) return undefined;
  return AREAS.find((a) => key.startsWith(plain(a.name)) || plain(a.name).startsWith(key))?.name;
}

/** Columnas: O.P.P., producto, cantidad, área, actividad, minutos y tipo, separadas por tabulador. */
export function parseRows(text: string): PastedRow[] {
  return text.split(/\r?\n/).flatMap((raw, i) => {
    if (!raw.trim()) return [];
    const cells = raw.split("\t").map((c) => c.trim());
    if (i === 0 && /^o\.?p\.?p\.?$/i.test(cells[0])) return [];
    const [opp = "", product = "", qty = "", area = "", name = "", minutes = "", kind = ""] = cells;
    return [{ line: i + 1, opp, product, qty, area, name, minutes, kind }];
  });
}

/** Las tres validaciones de RF-03 y los campos que la carga necesita, señalando la línea y el dato. */
export function checkRows(rows: PastedRow[], lines: Line[]): CheckedRow[] {
  return rows.map((row) => {
    const problems: Problem[] = [];
    const line = lines.find((l) => l.opp === row.opp);
    if (!row.opp) {
      const same = lines.filter((l) => plain(l.product) === plain(row.product) && plain(row.product));
      problems.push({ field: "opp", text: "Falta la O.P.P.", fix: same.length === 1 ? same[0].opp : undefined });
    } else if (!line) {
      problems.push({ field: "opp", text: `${row.opp} no está entre las líneas del pedido.` });
    }
    if (line && Number(row.qty) !== line.qty) {
      problems.push({ field: "qty", text: `El pedido dice ${line.qty} y aquí pone ${row.qty || "nada"}.`, fix: String(line.qty) });
    }
    const area = findArea(row.area);
    if (!area) problems.push({ field: "area", text: row.area ? `«${row.area}» no es un área.` : "Falta el área.", fix: suggestArea(row.area) });
    if (!row.name) problems.push({ field: "name", text: "Falta la actividad." });
    if (!/^[1-9]\d{0,4}$/.test(row.minutes)) problems.push({ field: "minutes", text: "Los minutos deben ser un número entero mayor que cero." });
    if (!/^(unidad|lote)$/i.test(row.kind)) problems.push({ field: "kind", text: "El tipo debe ser «unidad» o «lote»." });
    return { row, problems, area };
  });
}

/** RN-01: por unidad se multiplica por la cantidad; por lote el total no depende de ella. */
export const totalMinutes = (row: PastedRow, qty: number) =>
  /^lote$/i.test(row.kind) ? Number(row.minutes) : Number(row.minutes) * qty;
