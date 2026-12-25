import { readFileSync } from "node:fs";

import { strFromU8, unzipSync } from "fflate";

const plain = (xml: string) => xml.replace(/<[^>]+>/g, "").replaceAll("&lt;", "<").replaceAll("&gt;", ">").replaceAll("&quot;", '"').replaceAll("&amp;", "&");

/** Las filas de la primera hoja, tal como las guarda el archivo. */
export function excelRows(path: string): string[][] {
  const files = unzipSync(new Uint8Array(readFileSync(path)));
  const texts = [...strFromU8(files["xl/sharedStrings.xml"]).matchAll(/<si>(.*?)<\/si>/gs)].map((m) => plain(m[1]));
  return [...strFromU8(files["xl/worksheets/sheet1.xml"]).matchAll(/<row [^>]*>(.*?)<\/row>/gs)].map(([, row]) => {
    const cells: string[] = [];
    for (const [, column, attributes, body] of row.matchAll(/<c r="([A-Z]+)\d+"([^>]*?)(?:\/>|>(.*?)<\/c>)/gs)) {
      const value = plain(body ?? "");
      cells[column.charCodeAt(0) - 65] = attributes.includes('t="s"') ? texts[Number(value)] : value;
    }
    return cells;
  });
}
