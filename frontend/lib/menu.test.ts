import assert from "node:assert/strict";
import { test } from "node:test";

import { allowed, entryOf, menuFor, thumbFor } from "./menu.ts";

const hrefs = (permissions: string[]) => menuFor({ permissions }).flatMap((g) => g.links).map((l) => l.href);

test("rnf03: cada quien ve en el menú solo lo que puede abrir", () => {
  assert.deepEqual(hrefs([]), ["/sistema/ajustes"]);
  assert.deepEqual(hrefs(["produccion.ver"]), ["/sistema/programa", "/sistema/hoja", "/sistema/avance", "/sistema/ajustes"]);
  assert.equal(allowed({ permissions: ["produccion.ver"] }, "/sistema/pedidos"), false);
  assert.equal(allowed({ permissions: ["produccion.ver", "produccion.editar"] }, "/sistema/pedidos"), true);
  assert.equal(allowed({ permissions: [] }, "/sistema"), true);
});

test("la barra del teléfono nunca pasa de cinco", () => {
  const thumb = thumbFor({ permissions: ["produccion.ver", "produccion.editar", "produccion.aprobar"] }).map((l) => l.short);
  assert.deepEqual(thumb, ["Inicio", "Programa", "Personas", "Hoja", "Avance"]);
  assert.deepEqual(thumbFor({ permissions: ["ventas.ver", "ventas.editar", "produccion.ver"] }).map((l) => l.short), ["Inicio", "Solicitudes", "Cotizar", "Clientes", "Programa"]);
  assert.equal(thumbFor({ permissions: ["gerencia.ver", "produccion.ver", "ventas.ver"] })[1].short, "Indicadores");
  assert.deepEqual(thumbFor({ permissions: [] }).map((l) => l.short), ["Inicio", "Ajustes"]);
});

test("una ficha pertenece a la pantalla que la contiene", () => {
  assert.equal(entryOf("/sistema/pedidos/12")?.href, "/sistema/pedidos");
  assert.equal(entryOf("/sistema")?.href, "/sistema");
  assert.equal(entryOf("/sistema/otra"), undefined);
});
