import { axeProblems, enter, expect, test, toast, undo } from "./base";
import { excelRows } from "./excel";

test("rf02 y rf03: registrar un pedido con pegado, corregir los errores y verlo en la semana", async ({ page }) => {
  await enter(page, "/sistema/pedidos", "Planificación");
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
  await enter(page, "/sistema/programa");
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
  await panel.getByLabel(/^Motivo para entregar/).fill("El cliente recoge hoy");
  await panel.getByRole("button", { name: "Registrar" }).click();
  await expect(panel.getByText("30 de 80")).toBeVisible();
});

test("si lo filtrado está en la otra semana, lo dice y lleva allí", async ({ page }) => {
  await enter(page, "/sistema/programa");
  await page.getByRole("button", { name: "Semana siguiente" }).click();
  await page.locator("#f-order").selectOption("PV-0412");
  await page.getByRole("button", { name: "Ver la semana del 30 nov" }).click();
  await expect(page.locator(".week .task").first()).toContainText("OPP-0208");
});

test("rn04 y rn13: reprogramar pide motivo, confirma, deja registro y se deshace", async ({ page }) => {
  await enter(page, "/sistema/reprogramar");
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
  await enter(page, "/sistema/reprogramar", "Planificación");
  const confirm = page.getByRole("button", { name: "Confirmar los cambios" });
  await expect(confirm).toBeDisabled();
  await page.getByRole("radio", { name: /Correr su fecha/ }).check();
  await expect(confirm).toBeEnabled();
});

test("rf05: poner en espera y cerrar la espera", async ({ page }) => {
  await enter(page, "/sistema/reprogramar?vista=esperas");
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
  await enter(page, "/sistema/personas");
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
  await page.getByRole("button", { name: "Descargar Excel" }).click();
  const file = await wait;
  expect(file.suggestedFilename()).toBe("hoja-2026-12-02.xlsx");
  expect(excelRows(await file.path()).find((r) => r[0] === "OPP-0207" && r[1] === "Vaciado, segundo lote")!.slice(4, 6)).toEqual(["3", "180"]);
});

test("rn09: las horas extra cubren lo que falta y un valor imposible no se guarda", async ({ page }) => {
  await enter(page, "/sistema/personas");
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
  await enter(page, "/sistema/hoja");
  await expect(page.getByRole("heading", { name: "Hoja de trabajo" })).toBeVisible();
  await page.emulateMedia({ media: "print" });
  await expect(page.locator(".sidebar")).toBeHidden();
  await expect(page.locator(".topbar")).toBeHidden();
  const pdf = (await page.pdf({ format: "A4", preferCSSPageSize: true })).toString("latin1");
  expect(pdf.match(/\/Type\s*\/Page\b/g)?.length).toBe(2);
});

test("rf16 y rf19: registrar avance, tiempo ilegible y cierre de la espera al 100 %", async ({ page }) => {
  await enter(page, "/sistema/avance");
  const row = page.getByRole("row", { name: /OPP-0205 Laminado de piezas/ });
  await row.getByLabel(/^Minutos reales/).fill("dos horas");
  await row.getByLabel(/^Motivo de espera/).selectOption("Falta de material");
  await row.getByRole("button", { name: /^Guardar/ }).click();
  await expect(page.getByText("No se entiende «dos horas». Aún no hay minutos registrados.")).toBeVisible();
  await expect(page.getByRole("button", { name: "Avisos: 3" })).toBeVisible();
  await row.getByLabel(/^Minutos reales/).fill("1:30");
  await row.getByLabel(/^Avance/).selectOption("100");
  await expect(row.getByLabel(/^Motivo de espera/)).toBeDisabled();
  /* Lo escrito mientras se guardaba lo anterior sigue ahí. */
  await expect(toast(page)).toContainText("avance 50 % guardado");
  await expect(row.getByLabel(/^Avance/)).toHaveValue("100");
  await row.getByRole("button", { name: /^Guardar/ }).click();
  await expect(page.getByRole("button", { name: "Atrasadas (4)" })).toBeVisible();
  await page.goto("/sistema/reprogramar?vista=esperas");
  await expect(page.getByRole("heading", { name: "En espera ahora (2)" })).toBeVisible();
});

test("rnf04: lo que guarda una persona lo ve la otra sin recargar", async ({ page, browser, baseURL }) => {
  await enter(page, "/sistema/personas");
  const other = await (await browser.newContext({ baseURL })).newPage();
  await enter(other, "/sistema/hoja", "Planificación");
  const line = other.getByRole("row", { name: /OPP-0207.*Vaciado, segundo lote/ });
  await expect(line).toContainText("270");
  await page.getByRole("group", { name: "Personas en Vaciado, segundo lote de OPP-0207" }).getByRole("button", { name: /^Añadir/ }).click();
  await expect(line).toContainText("180", { timeout: 10_000 });
  await other.context().close();
});

test("rn13: confirmar sobre un programa que otra persona cambió se rechaza y no guarda nada", async ({ page, api, expected }) => {
  expected.errors.push(/409/);
  await enter(page, "/sistema/reprogramar");
  await page.getByLabel("Motivo").fill("Choque");
  await expect(page.getByText(/actividades se mueven/)).toBeVisible();
  /* La web no se entera hasta la siguiente consulta: se retiene para que confirme con lo que estaba mirando. */
  await page.route("**/api/plan/version", () => {});
  expect((await api("PUT", "/areas/con/days/2026-12-04/overtime", { minutes: 60 })).status).toBe(200);
  await page.getByRole("button", { name: "Confirmar los cambios" }).click();
  await page.getByRole("dialog").getByRole("button", { name: "Confirmar los cambios" }).click();
  await expect(toast(page)).toContainText("El programa cambió mientras lo mirabas");
  await expect(page.getByLabel("Motivo")).toHaveValue("Choque");
  await expect(page.getByText("Motivo: Choque")).toHaveCount(0);
});

test("rf18: la plantilla cambia desde una fecha y solo la mueve supervisión", async ({ page, browser, baseURL }) => {
  await enter(page, "/sistema/personas");
  await page.getByRole("button", { name: "Cambiar la plantilla" }).click();
  await expect(page.getByText("Escribe un número entero, de 0 a 500.")).toBeVisible();
  await page.getByLabel("Área que cambia").selectOption({ label: "Pintura, hoy 2" });
  await page.getByLabel("Personas en plantilla").fill("4");
  await page.getByLabel("Desde el día").fill("2026-12-03");
  await page.getByRole("button", { name: "Cambiar la plantilla" }).click();
  await expect(toast(page)).toContainText("Pintura: 4 personas en plantilla desde el jue 3 dic.");
  const present = page.getByRole("group", { name: "Presentes en Pintura" }).locator("output");
  await expect(present).toHaveText("2");
  await page.getByRole("button", { name: "jue 3 dic" }).click();
  await expect(present).toHaveText("4");
  await expect(page.getByText("Pintura: faltan")).toHaveCount(0);

  const other = await (await browser.newContext({ baseURL })).newPage();
  await enter(other, "/sistema/personas", "Planificación");
  await expect(other.getByText("La plantilla de cada área la cambia supervisión.")).toBeVisible();
  await expect(other.getByRole("button", { name: "Cambiar la plantilla" })).toHaveCount(0);
  await other.context().close();
});

test("rn08 y rf14: entregar lo que falta deja la O.P.P. entregada", async ({ page }) => {
  await enter(page, "/sistema/programa");
  await page.getByRole("button", { name: "Por pedido" }).click();
  await page.getByRole("button", { name: "OPP-0201" }).click();
  const panel = page.getByRole("dialog", { name: "OPP-0201" });
  await panel.getByLabel(/entrega parcial/).fill("20");
  await panel.getByLabel(/^Motivo para entregar/).fill("El cliente recoge hoy");
  await panel.getByRole("button", { name: "Registrar" }).click();
  await expect(panel.getByText("40 de 40")).toBeVisible();
  await expect(panel.locator(".facts")).toContainText("Entregado");
  await expect(panel.getByLabel(/entrega parcial/)).toHaveCount(0);
});

test("lo guardado sobrevive a recargar y el ejemplo se restaura con confirmación", async ({ page }) => {
  await enter(page, "/sistema/personas");
  const present = page.getByRole("group", { name: "Presentes en Concreto" });
  await present.getByRole("button", { name: /^Quitar/ }).click();
  await page.reload();
  await expect(present.locator("output")).toHaveText("3");
  await page.getByRole("button", { name: "Supervisión" }).click();
  await page.getByRole("button", { name: "Restaurar los datos de ejemplo" }).click();
  await page.getByRole("button", { name: "Borrar y restaurar el ejemplo" }).click();
  await expect(toast(page)).toContainText("Se restauraron los datos de ejemplo.", { timeout: 15_000 });
  await expect(present.locator("output")).toHaveText("4");
});

test("reprogramar aguanta que desaparezca la O.P.P. que se estaba mirando", async ({ page, api }) => {
  const saved = await api("POST", "/orders", {
    number: "PV/26", commercial: "2026-12-04",
    lines: [{ code: "0215/26", product: "Poste", quantity: 2, family: "poste" }],
    activities: [{ row: 1, line: "0215/26", quantity: 2, area: "pin", name: "Base", minutes: 60, kind: "por_unidad" }],
  });
  expect(saved.status).toBe(201);
  const { change } = (await saved.json()) as { change: number };
  await enter(page, "/sistema/reprogramar?opp=0215%2F26");
  await expect(page.getByRole("heading", { name: "Resultado" })).toBeVisible();
  await page.route("**/api/reschedule/preview", (route) => setTimeout(() => void route.continue().catch(() => null), 1500));
  expect((await api("POST", `/changes/${change}/undo`)).status).toBe(200);
  await expect(page.getByText("0215/26 no existe.")).toBeVisible({ timeout: 10_000 });
  await expect(page.getByRole("button", { name: "Confirmar los cambios" })).toBeEnabled({ timeout: 10_000 });
});

test("rf05: si el cálculo falla por un corte, se repite solo", async ({ page, expected }) => {
  expected.errors.push(/Failed to load resource/);
  await page.route("**/api/reschedule/preview", (route) => route.abort());
  await enter(page, "/sistema/reprogramar");
  await expect(page.getByText("No se pudo calcular el cambio")).toBeVisible();
  await page.unroute("**/api/reschedule/preview");
  await expect(page.getByRole("heading", { name: "Resultado" })).toBeVisible({ timeout: 10_000 });
});

test("rf14: si la entrega entró pero la respuesta se perdió, repetirla no la duplica", async ({ page, expected }) => {
  expected.errors.push(/Failed to load resource/);
  await enter(page, "/sistema/programa");
  await page.getByRole("button", { name: "Por pedido" }).click();
  await page.getByRole("button", { name: "OPP-0201" }).click();
  const panel = page.getByRole("dialog", { name: "OPP-0201" });
  await page.route("**/deliveries", async (route) => { await route.fetch(); await route.fulfill({ status: 500, body: "" }); });
  await panel.getByLabel(/entrega parcial/).fill("5");
  await panel.getByLabel(/^Motivo para entregar/).fill("El cliente recoge hoy");
  await panel.getByRole("button", { name: "Registrar" }).click();
  await expect(toast(page)).toContainText("No se sabe si el cambio se guardó");
  await expect(panel.getByText("25 de 40")).toBeVisible();
});

test("rf14: sin avance no se entrega, salvo que supervisión lo autorice con un motivo", async ({ page }) => {
  const open = async (who: string) => {
    await enter(page, "/sistema/programa", who);
    await page.getByRole("button", { name: "Por pedido" }).click();
    await page.getByRole("button", { name: "OPP-0201" }).click();
    return page.getByRole("dialog", { name: "OPP-0201" });
  };
  const plans = await open("Planificación");
  await expect(plans.getByText("todavía no hay unidades terminadas por entregar")).toBeVisible();
  await plans.getByLabel(/entrega parcial/).fill("5");
  await expect(plans.getByLabel(/^Motivo para entregar/)).toHaveCount(0);
  await plans.getByRole("button", { name: "Registrar" }).click();
  await expect(plans.getByText("pide a supervisión que lo autorice")).toBeVisible();

  const supervises = await open("Supervisión");
  await supervises.getByLabel(/entrega parcial/).fill("5");
  await supervises.getByRole("button", { name: "Registrar" }).click();
  await expect(supervises.getByText("Escribe el motivo.")).toBeVisible();
  expect(await axeProblems(page)).toEqual([]);
  await supervises.getByLabel(/^Motivo para entregar/).fill("El cliente recoge hoy");
  await supervises.getByRole("button", { name: "Registrar" }).click();
  await expect(toast(page)).toContainText("Entrega de 5 unidades de OPP-0201 registrada.");
  await expect(supervises.getByText("25 de 40")).toBeVisible();
});

test("rnf02: al volver a una copia anterior, la pantalla abierta se pone al día", async ({ page, api }) => {
  const old = await (await api("GET", "/plan")).json();
  expect((await api("PUT", "/areas/con/days/2026-12-02/present", { people: 1 })).status).toBe(200);
  await enter(page, "/sistema/personas");
  const present = page.getByRole("group", { name: "Presentes en Concreto" }).locator("output");
  await expect(present).toHaveText("1");
  await page.route("**/api/plan", (route) => route.fulfill({ json: old }));
  await page.route("**/api/plan/version", (route) => route.fulfill({ json: { version: old.version, now: old.now } }));
  await expect(present).toHaveText("4", { timeout: 10_000 });
});

test("supervisión anula un pedido con su motivo, y puede deshacerlo", async ({ page, api }) => {
  const plan = (await (await api("GET", "/plan")).json()) as { lines: { code: string; order: string; deliveries: unknown[] }[] };
  const line = plan.lines.find((l) => plan.lines.every((o) => o.order !== l.order || !o.deliveries.length))!;
  const dialog = page.getByRole("dialog");
  await enter(page, `/sistema/programa?pedido=${line.order}`);
  const tasks = page.locator(".week .task", { hasText: line.code });
  await tasks.first().click();
  await dialog.getByRole("button", { name: `Anular ${line.order}` }).click();
  await expect(dialog.getByRole("heading", { name: `Anular ${line.order}` })).toBeVisible();
  await dialog.getByRole("button", { name: "Anular pedido" }).click();
  await expect(dialog.getByLabel("Por qué")).toBeFocused();
  expect(await axeProblems(page)).toEqual([]);
  await dialog.getByLabel("Por qué").fill("El cliente desistió.");
  await dialog.getByRole("button", { name: "Anular pedido" }).click();
  await expect(toast(page)).toContainText(`${line.order} anulado.`);
  await expect(tasks).toHaveCount(0);
  await undo(page);
  await expect(tasks.first()).toBeVisible();

  await enter(page, `/sistema/programa?pedido=${line.order}`, "Planificación");
  await page.locator(".week .task", { hasText: line.code }).first().click();
  await expect(dialog.getByRole("button", { name: `Corregir ${line.order}` })).toBeVisible();
  await expect(dialog.getByRole("button", { name: `Anular ${line.order}` })).toHaveCount(0);
});
