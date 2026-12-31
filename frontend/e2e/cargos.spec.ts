import { enter, expect, test, toast } from "./base";

test("rnf03: ventas ve el programa, pero no los botones ni las pantallas de planificar", async ({ page }) => {
  await enter(page, "/sistema", "Ventas");
  await expect(page.getByRole("heading", { level: 1 })).toContainText("Ventas");
  const menu = page.getByRole("navigation", { name: "Principal" });
  await expect(menu.getByRole("link", { name: "Programa de la semana" })).toBeVisible();
  await expect(menu.getByRole("link", { name: "Reprogramar" })).toHaveCount(0);
  await expect(page.getByRole("button", { name: /^Avisos/ })).toHaveCount(0);
  await page.goto("/sistema/avance");
  await expect(page.getByRole("heading", { level: 1 })).toHaveText("Tablero de avance");
  await expect(page.getByRole("heading", { name: "Registrar avance" })).toHaveCount(0);
  await page.goto("/sistema/pedidos");
  await expect(page.getByRole("heading", { level: 1 })).toHaveText("Tu cargo no abre esta pantalla");
});

test("rnf03: un cargo sin producción entra sin error y no pide el programa", async ({ page }) => {
  const asked: string[] = [];
  page.on("request", (r) => { if (r.url().endsWith("/api/plan")) asked.push(r.url()); });
  await enter(page, "/sistema", "Compras");
  await expect(page.getByRole("heading", { level: 1 })).toContainText("Compras");
  await expect(page.locator(".topbar").getByText("Datos de ejemplo")).toBeVisible();
  await page.goto("/sistema/ajustes");
  await expect(page.getByText("No hay cambios de este tipo.")).toBeVisible();
  await expect(page.getByRole("button", { name: "Cuentas" })).toHaveCount(0);
  expect(asked).toEqual([]);
});

test("rnf03: administración da un permiso y el cargo lo tiene al entrar", async ({ page, browser, baseURL }) => {
  await enter(page, "/sistema/ajustes?vista=permisos", "Administración");
  await page.getByLabel("Cargo", { exact: true }).selectOption({ label: "Mantenimiento" });
  const box = page.getByRole("checkbox", { name: "Registrar pedidos, repartir personas y anotar avance" });
  await expect(box).not.toBeChecked();
  await box.check();
  /* Para trabajar en un área hace falta verla: se marca sola. */
  await expect(page.getByRole("checkbox", { name: "Ver el programa, la hoja y el avance" })).toBeChecked();
  await page.getByRole("button", { name: "Guardar los permisos de Mantenimiento" }).click();
  await expect(toast(page)).toContainText("Mantenimiento: permisos guardados.");

  const other = await browser.newContext({ baseURL });
  const person = await other.newPage();
  await enter(person, "/sistema/pedidos", "Mantenimiento");
  await expect(person.getByRole("heading", { level: 1 })).toHaveText("Registro de pedido");
  await other.close();

  /* Los permisos no son datos de ejemplo: se dejan como estaban. */
  await page.getByRole("checkbox", { name: "Ver el programa, la hoja y el avance" }).uncheck();
  await expect(box).not.toBeChecked();
  await page.getByRole("button", { name: "Guardar los permisos de Mantenimiento" }).click();
  await expect(page.getByRole("button", { name: "Guardar los permisos de Mantenimiento" })).toBeDisabled();
});

test("las direcciones de antes llevan a su pantalla", async ({ page }) => {
  await enter(page);
  await page.goto("/programa?pedido=PV-0412");
  await expect(page).toHaveURL(/\/sistema\/programa\?pedido=PV-0412$/);
  await expect(page.locator("#f-order")).toHaveValue("PV-0412");
});
