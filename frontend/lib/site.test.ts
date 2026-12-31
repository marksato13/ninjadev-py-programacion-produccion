import assert from "node:assert/strict";
import { test } from "node:test";

import { blocksOf, longDate } from "./site.ts";

test("un artículo se parte en subtítulos y párrafos", () => {
  assert.deepEqual(blocksOf("Uno\nsigue\r\n\r\n## Dos\n\n\n  Tres "), [
    { kind: "text", text: "Uno\nsigue" }, { kind: "title", text: "Dos" }, { kind: "text", text: "Tres" },
  ]);
  assert.deepEqual(blocksOf("  \n\n "), []);
});

test("la fecha se lee igual en cualquier zona horaria", () => assert.equal(longDate("2026-12-01"), "1 de diciembre de 2026"));
