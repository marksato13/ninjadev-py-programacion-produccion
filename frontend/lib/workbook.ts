import type { CellObject, Feature, FileContent, Image, Row } from "write-excel-file/universal-single-thread";

import { DAYS, hhmm, NOW, shiftText } from "./calendar.ts";
import { AREAS, WAIT_REASONS } from "./reference.ts";
import { sheetRows, type SheetRow } from "./sheet.ts";
import type { Plan } from "./types.ts";

/** Una hoja lista para escribir: los datos y dónde están la cabecera y el final de la tabla. */
export type Book = { sheet: string; title: string; rows: Row[]; widths: number[]; head: number; last: number; filter: boolean };
export type Logo = { content: Blob; width: number; height: number };

type Value = string | number | Date | null;
/** El formato del Excel es esta lista: cambiar el orden, el título o el ancho aquí cambia el archivo. */
type Column<T> = { title: string; width: number; value: (item: T) => Value; align?: "center" | "right"; format?: string; fill?: boolean };

const INK = "#1b1b1a", LINE = "#b9b9b4", AMBER = "#f7a600", ENTRY = "#fff4d6", BAND = "#ececea";
const BORDER = { borderStyle: "thin", borderColor: LINE } as const;

function cell(value: Value, style: Omit<CellObject, "value" | "type">): CellObject {
  /* La librería no admite formato de número en una celda vacía. */
  if (value === null) return { ...style, format: undefined };
  if (typeof value === "number") return { ...style, value, type: Number } as CellObject;
  if (value instanceof Date) return { ...style, value, type: Date } as CellObject;
  /* Con tipo de texto, Excel no ejecuta como fórmula lo que alguien escribió en un pedido. */
  return { ...style, value, type: String } as CellObject;
}

const heading = <T>(columns: Column<T>[]): Row =>
  columns.map((c) => cell(c.title, { ...BORDER, backgroundColor: INK, textColor: "#ffffff", fontWeight: "bold", wrap: true, align: c.align ?? "left", alignVertical: "center", height: 32 }));

const line = <T>(columns: Column<T>[], item: T): Row =>
  columns.map((c) => cell(c.value(item), { ...BORDER, wrap: true, align: c.align ?? "left", alignVertical: "center", format: c.format, backgroundColor: c.fill ? ENTRY : undefined }));

/** Título a la izquierda. Las dos últimas columnas quedan libres para el logotipo. */
function top(title: string, detail: string, width: number): Row[] {
  const wide = (value: string, style: Omit<CellObject, "value" | "type">): Row => [cell(value, { ...style, columnSpan: width - 2, alignVertical: "center" }), ...Array<null>(width - 1).fill(null)];
  const rule: Row = Array.from({ length: width }, () => ({ height: 6, topBorderStyle: "thick", topBorderColor: AMBER }));
  return [
    wide(title, { fontSize: 16, fontWeight: "bold", textColor: INK, height: 28 }),
    wide(`${detail}. Datos del ${DAYS[NOW.day].date}, ${hhmm(NOW.clock)}`, { textColor: "#5c5c5a", height: 18 }),
    rule,
  ];
}

const areaName = (id: string) => AREAS.find((a) => a.id === id)!.name;
/** «de 8» es una parte de la actividad y se queda como texto; lo demás se puede sumar. */
const quantity = (qty: string) => (/^\d+$/.test(qty) ? Number(qty) : qty);

/** RF-20: los días elegidos en una sola tabla, con lo planificado y las columnas de lo real. */
export function programBook(plan: Plan, days: number[]): Book {
  type Item = { day: number; row: SheetRow };
  const opps = new Map(plan.opps.map((o) => [o.id, o]));
  const columns: Column<Item>[] = [
    { title: "Fecha", width: 11, format: "dd/mm/yyyy", value: ({ day }) => new Date(`${DAYS[day].iso}T00:00:00Z`) },
    { title: "Área", width: 14, value: ({ row }) => areaName(row.area) },
    { title: "Pedido", width: 11, value: ({ row }) => opps.get(row.opp)!.order },
    { title: "O.P.P.", width: 11, value: ({ row }) => row.opp },
    { title: "Producto", width: 26, value: ({ row }) => opps.get(row.opp)!.product },
    { title: "Actividad", width: 32, value: ({ row }) => row.name },
    { title: "Horario", width: 15, value: ({ row }) => row.time },
    { title: "Cantidad", width: 10, align: "right", value: ({ row }) => quantity(row.qty) },
    { title: "Personas", width: 10, align: "right", value: ({ row }) => row.people },
    { title: "Minutos previstos", width: 10, align: "right", value: ({ row }) => row.minutes },
    { title: "Avance", width: 9, align: "right", format: "0%", fill: true, value: ({ row }) => { const done = plan.progress[row.id]; return done ? done.pct / 100 : null; } },
    { title: "Minutos reales", width: 10, align: "right", fill: true, value: ({ row }) => plan.progress[row.id]?.minutes ?? null },
    { title: "Motivo de espera", width: 20, value: ({ row }) => row.wait },
    { title: "Observaciones", width: 24, fill: true, value: () => null },
  ];
  const items = days.flatMap((day) => sheetRows(plan, day).map((row) => ({ day, row })));
  const first = DAYS[days[0]], last = DAYS[days.at(-1)!];
  const title = "Programa de producción";
  const rows = [...top(title, `Del ${first.date} al ${last.date}`, columns.length), heading(columns), ...items.map((item) => line(columns, item))];
  return { sheet: "Programa", title, rows, widths: columns.map((c) => c.width), head: 4, last: rows.length, filter: items.length > 0 };
}

/** RF-17: la hoja del día, igual que la impresa, con las columnas que se llenan en planta. */
export function dayBook(items: SheetRow[], day: number): Book {
  const columns: Column<SheetRow>[] = [
    { title: "O.P.P.", width: 12, value: (r) => r.opp },
    { title: "Actividad", width: 40, value: (r) => (r.high ? `${r.name} (prioridad alta)` : r.name) },
    { title: "Horario", width: 16, value: (r) => r.time },
    { title: "Cantidad", width: 10, align: "right", value: (r) => quantity(r.qty) },
    { title: "Personas", width: 10, align: "right", value: (r) => r.people },
    { title: "Minutos previstos", width: 10, align: "right", value: (r) => r.minutes },
    { title: "Hecho (u)", width: 10, align: "right", fill: true, value: () => null },
    { title: "Minutos reales", width: 10, align: "right", fill: true, value: () => null },
    { title: "Espera y notas", width: 30, fill: true, value: (r) => r.wait },
  ];
  const band = (name: string): Row => [
    cell(name, { ...BORDER, backgroundColor: BAND, fontWeight: "bold", height: 20, alignVertical: "center", columnSpan: columns.length }),
    ...Array<null>(columns.length - 1).fill(null),
  ];
  const title = "Hoja de trabajo";
  const table = AREAS.flatMap((a) => {
    const own = items.filter((r) => r.area === a.id);
    return own.length ? [band(a.name), ...own.map((r) => line(columns, r))] : [];
  });
  const rows = [...top(title, `${DAYS[day].name} ${DAYS[day].date}, ${shiftText(day)}`, columns.length), heading(columns), ...table];
  const last = rows.length;
  const sign = (text: string, columnSpan: number): Row => [cell(text, { columnSpan, topBorderStyle: "thin", topBorderColor: INK }), ...Array<null>(columnSpan - 1).fill(null)];
  rows.push(
    [cell(`Motivos de espera: ${WAIT_REASONS.map((r, i) => `${i + 1}: ${r.name}`).join("; ")}. Los minutos son de reloj.`, { columnSpan: columns.length, wrap: true, height: 32, textColor: "#5c5c5a", alignVertical: "center" })],
    [{ height: 36 }],
    [...sign("Entrega, nombre y firma", 2), null, null, null, ...sign("Recibe, nombre y firma", 4)],
  );
  return { sheet: "Hoja del día", title, rows, widths: columns.map((c) => c.width), head: 4, last, filter: false };
}

/** Al imprimir: todas las columnas en el ancho de una A4 y la cabecera repetida en cada página. */
const printing = (book: Book): Feature<FileContent | string> => ({
  files: {
    transform: {
      "xl/worksheets/sheet{id}.xml": {
        transform: (xml) => xml
          .replace(/(<worksheet[^>]*>)/, '$1<sheetPr><pageSetUpPr fitToPage="1"/></sheetPr>')
          .replace(/<pageMargins [^>]*>/, '<pageMargins left="0.4" right="0.4" top="0.4" bottom="0.4" header="0.2" footer="0.2"/>')
          .replace("<pageSetup ", '<pageSetup fitToWidth="1" fitToHeight="0" '),
      },
      "xl/workbook.xml": {
        transform: (xml) => {
          const name = `<definedName name="_xlnm.Print_Titles" localSheetId="0">'${book.sheet}'!$${book.head}:$${book.head}</definedName>`;
          return xml.includes("<definedNames/>") ? xml.replace("<definedNames/>", `<definedNames>${name}</definedNames>`) : xml.replace("</definedNames>", `${name}</definedNames>`);
        },
      },
    },
  },
});

export async function writeBook(book: Book, logo?: Logo): Promise<Blob> {
  /* La librería pesa y solo hace falta al descargar. */
  const { default: write } = await import("write-excel-file/universal-single-thread");
  const image: Image[] = logo ? [{
    content: logo.content, contentType: "image/png", width: logo.width, height: logo.height, dpi: 96,
    anchor: { row: 1, column: book.widths.length - 1 }, offsetX: 4, offsetY: 4, title: "Logotipo",
  }] : [];
  return write(book.rows, {
    sheet: book.sheet, columns: book.widths.map((width) => ({ width })), orientation: "landscape", stickyRowsCount: book.head, showGridLines: false, images: image,
    autoFilter: book.filter ? { from: { row: book.head, column: 1 }, to: { row: book.last, column: book.widths.length } } : undefined,
  }, { fontFamily: "Calibri", fontSize: 11, features: [printing(book)] }).toBlob();
}
