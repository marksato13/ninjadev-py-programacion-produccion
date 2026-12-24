import { readFileSync } from "node:fs";

import { enter, expect, test, toast, undo } from "./base";

test("rf02 y rf03: registrar un pedido con pegado, corregir los errores y verlo en la semana", async ({ page }) => {
  await enter(page, "/pedidos", "Planificación");
  await expect(page.getByLabel("Prioridad")).toBeDisabled();
  await page.getByRole("button", { name: "Guardar y programar" }).click();
  await expect(page.getByText("Falta corregir algo antes de guardar")).toBeVisible();
  await expect(page.getByLabel("Pedido de venta")).toBeFocused();

  await page.getByRole("button", { name: "Llenar con un ejemplo" }).click();
  await expect(page.getByText("3 con error")).toBeVisible();
  await page.getByRole("button", { name: /^Usar OPP-0214/ }).click();
  await page.getByRole("button", { name: /^Usar 10/ }).click();
  await page.getByRole("button", { name: /^Usar Pintura/ }).click();
  await expect(page.getByText("8 correctas")).toBeVisible();

  /* Lo escrito sigue ahí al ir a otra pantalla y volver. */
  const menu = page.getByRole("navigation", { name: "Principal" });
  await menu.getByRole("link", { name: "Tablero de avance" }).click();
  await expect(page.getByRole("heading", { name: "Tablero de avance" })).toBeVisible();
  await menu.getByRole("link", { name: "Registro de pedido" }).click();
  await expect(page.getByLabel("Pedido de venta")).toHaveValue("PV-0415");

  await page.getByRole("button", { name: "Vaciar" }).click();
  await expect(page.getByLabel("Pedido de venta")).toHaveValue("");
  /* «Deshacer» también vale desde otra pantalla. */
  await menu.getByRole("link", { name: "Inicio" }).click();
  await expect(page.getByRole("heading", { level: 1 })).toContainText("Planificación");
  await undo(page);
  await menu.getByRole("link", { name: "Registro de pedido" }).click();
  await expect(page.getByLabel("Pedido de venta")).toHaveValue("PV-0415");

  await page.getByRole("button", { name: "Guardar y programar" }).click();
  await expect(page).toHaveURL(/pedido=PV-0415/);
  await expect(toast(page)).toContainText("PV-0415 guardado y programado");
  await expect(page.locator("#f-order")).toHaveValue("PV-0415");
  await expect(page.locator(".week .task").first()).toContainText(/OPP-021[45]/);
  await page.reload();
  await expect(page.locator("#f-order")).toHaveValue("PV-0415");
});

test("rf01: filtros de la semana, vista por pedido y ficha", async ({ page }) => {
  await enter(page, "/programa");
  await page.locator("#f-order").selectOption("PV-0412");
  const tasks = page.locator(".week .task");
  for (const text of await tasks.allTextContents()) expect(text).toContain("OPP-0208");
  await page.getByRole("button", { name: "Por pedido" }).click();
  await expect(page.getByRole("heading", { name: /PV-04/ })).toHaveCount(1);
  await page.getByRole("button", { name: "Quitar filtros" }).click();
  await expect(page.getByRole("heading", { name: /PV-04/ })).toHaveCount(7);
  await page.getByRole("button", { name: "OPP-0206" }).click();
  const panel = page.getByRole("dialog", { name: "OPP-0206" });
  await panel.getByLabel(/entrega parcial/).fill("999");
  await panel.getByRole("button", { name: "Registrar" }).click();
  await expect(panel.getByText("Escribe un número entero entre 1 y 80.")).toBeVisible();
  await panel.getByLabel(/entrega parcial/).fill("30");
  await panel.getByRole("button", { name: "Registrar" }).click();
  await expect(panel.getByText("30 de 80")).toBeVisible();
});

test("si lo filtrado está en la otra semana, lo dice y lleva allí", async ({ page }) => {
  await enter(page, "/programa");
  await page.getByRole("button", { name: "Semana siguiente" }).click();
  await page.locator("#f-order").selectOption("PV-0412");
  await page.getByRole("button", { name: "Ver la semana anterior" }).click();
  await expect(page.locator(".week .task").first()).toContainText("OPP-0208");
});

test("rn04 y rn13: reprogramar pide motivo, confirma, deja registro y se deshace", async ({ page }) => {
  await enter(page, "/reprogramar");
  await expect(page.getByRole("heading", { name: "Pintura no alcanza el jue 3 dic" })).toBeVisible();
  await page.getByRole("button", { name: "Confirmar los cambios" }).click();
  await expect(page.getByLabel("Motivo")).toBeFocused();
  await page.getByLabel("Motivo").fill("Prueba de punta a punta");
  await page.getByRole("button", { name: "Confirmar los cambios" }).click();
  await page.getByRole("dialog").getByRole("button", { name: "Confirmar los cambios" }).click();
  await expect(page.getByText("Motivo: Prueba de punta a punta")).toBeVisible();
  await expect(page.getByRole("heading", { name: "Pintura no alcanza el jue 3 dic" })).toHaveCount(0);
  await undo(page);
  await expect(page.getByRole("heading", { name: "Pintura no alcanza el jue 3 dic" })).toBeVisible();
});

test("rn11: planificación no puede dar prioridad, pero sí correr la fecha", async ({ page }) => {
  await enter(page, "/reprogramar", "Planificación");
  const confirm = page.getByRole("button", { name: "Confirmar los cambios" });
  await expect(confirm).toBeDisabled();
  await page.getByRole("radio", { name: /Correr su fecha/ }).check();
  await expect(confirm).toBeEnabled();
});

test("rf05: poner en espera y cerrar la espera", async ({ page }) => {
  await enter(page, "/reprogramar?vista=esperas");
  await page.getByRole("button", { name: "Poner en espera" }).click();
  await expect(page.getByText("Elige la actividad.")).toBeVisible();
  await page.getByLabel("Actividad", { exact: true }).selectOption({ index: 1 });
  await page.getByLabel("Motivo").selectOption("Otro");
  await page.getByRole("button", { name: "Poner en espera" }).click();
  await expect(page.getByText("Explica el motivo.")).toBeVisible();
  await page.getByLabel("Detalle").fill("Falta la O.P. firmada");
  await page.getByRole("button", { name: "Poner en espera" }).click();
  await expect(page.getByText("Otro: falta la O.P. firmada")).toBeVisible();
  await page.getByRole("button", { name: /^Cerrar la espera/ }).first().click();
  await expect(page.getByRole("heading", { name: "En espera ahora (2)" })).toBeVisible();
});

test("rf06, rf07 y rf17: lo asignado llega igual a la hoja, al texto y al archivo", async ({ page, context }) => {
  await context.grantPermissions(["clipboard-read", "clipboard-write"]);
  await enter(page, "/personas");
  const row = page.getByRole("row", { name: /OPP-0207.*Vaciado, segundo lote/ });
  await expect(row).toContainText("4,5");
  await row.getByRole("button", { name: /^Añadir/ }).click();
  await expect(row).toContainText("3\u00a0h");
  await page.getByRole("link", { name: "Abrir la hoja del día" }).click();
  await expect(page.getByRole("row", { name: /OPP-0207.*Vaciado, segundo lote/ })).toContainText("180");
  await page.getByRole("button", { name: "Copiar como texto" }).click();
  await expect(toast(page)).toContainText("Texto copiado");
  expect(await page.evaluate(() => navigator.clipboard.readText())).toMatch(/OPP-0207, Vaciado, segundo lote.*3 pers\., 180 min/);
  const wait = page.waitForEvent("download");
  await page.getByRole("button", { name: "Descargar para Excel" }).click();
  const file = await wait;
  expect(file.suggestedFilename()).toBe("hoja-2026-12-02.csv");
  expect(readFileSync(await file.path(), "utf8")).toMatch(/"OPP-0207";"Vaciado, segundo lote".*"3";"180"/);
});

test("rn09: las horas extra cubren lo que falta y un valor imposible no se guarda", async ({ page }) => {
  await enter(page, "/personas");
  await page.getByRole("button", { name: "jue 3 dic" }).click();
  const field = page.getByLabel("Horas extra en Pintura");
  await field.fill("30");
  await field.blur();
  await expect(page.getByText("Entre 0 y 24.")).toBeVisible();
  await field.fill("11");
  await field.blur();
  await expect(page.getByText("Pintura: faltan")).toHaveCount(0);
});

test("la hoja se imprime en A4 sin menú", async ({ page }) => {
  await enter(page, "/hoja");
  await page.emulateMedia({ media: "print" });
  await expect(page.locator(".sidebar")).toBeHidden();
  await expect(page.locator(".topbar")).toBeHidden();
  const pdf = (await page.pdf({ format: "A4", preferCSSPageSize: true })).toString("latin1");
  expect(pdf.match(/\/Type\s*\/Page\b/g)?.length).toBe(2);
});

test("rf16 y rf19: registrar avance, tiempo ilegible y cierre de la espera al 100 %", async ({ page }) => {
  await enter(page, "/avance");
  const row = page.getByRole("row", { name: /OPP-0205 Laminado de piezas/ });
  await row.getByLabel(/^Minutos reales/).fill("dos horas");
  await row.getByLabel(/^Motivo de espera/).selectOption("Falta de material");
  await row.getByRole("button", { name: /^Guardar/ }).click();
  await expect(page.getByText("No se entiende «dos horas». Aún no hay minutos registrados.")).toBeVisible();
  await expect(page.getByRole("button", { name: "Avisos: 3" })).toBeVisible();
  await row.getByLabel(/^Minutos reales/).fill("1:30");
  await row.getByLabel(/^Avance/).selectOption("100");
  await expect(row.getByLabel(/^Motivo de espera/)).toBeDisabled();
  await row.getByRole("button", { name: /^Guardar/ }).click();
  await expect(page.getByRole("button", { name: "Atrasadas (4)" })).toBeVisible();
  await page.goto("/reprogramar?vista=esperas");
  await expect(page.getByRole("heading", { name: "En espera ahora (2)" })).toBeVisible();
});

test("lo guardado sobrevive a recargar y se restaura desde la cuenta", async ({ page }) => {
  await enter(page, "/personas");
  const present = page.getByRole("group", { name: "Presentes en Concreto" });
  await present.getByRole("button", { name: /^Quitar/ }).click();
  await page.reload();
  await expect(present.locator("output")).toHaveText("3");
  await page.getByRole("button", { name: "Supervisión" }).click();
  await page.getByRole("button", { name: "Restaurar los datos de ejemplo" }).click();
  await expect(present.locator("output")).toHaveText("4");
});
