import { axeProblems, enter, expect, test, toast } from "./base";

test("de lo que falta en almacén a la orden, y de lo que llega otra vez a almacén", async ({ page }) => {
  test.slow();
  await enter(page, "/sistema/almacen", "Almacén");
  await page.getByRole("button", { name: /^Faltan/ }).click();
  await page.getByRole("link", { name: /PIN-02/ }).click();
  await page.getByRole("button", { name: "Pedir a Compras" }).click();
  const dialog = page.getByRole("dialog");
  await dialog.getByLabel("Cantidad").fill("4");
  await dialog.getByLabel("Para qué").fill("Ensayo de pintura");
  await dialog.getByRole("button", { name: "Enviar pedido" }).click();
  await expect(toast(page)).toContainText("Pedido de PIN-02 enviado a Compras.");

  await enter(page, "/sistema/compras", "Compras");
  /* Ya había otro de 6 galones: los dos van en una sola línea. */
  const rows = page.getByRole("row", { name: /PIN-02/ });
  await expect(rows).toHaveCount(2);
  for (const box of await rows.getByRole("checkbox").all()) await box.check();
  await page.getByRole("button", { name: "Hacer orden con 2 requerimientos" }).click();
  await expect(dialog.getByLabel("Cantidad")).toHaveValue("10");
  await dialog.getByLabel("Proveedor").selectOption({ label: "Pinturas Inventadas: Pinturas y solventes" });
  await dialog.getByLabel("Precio sin impuesto").fill("32.5");
  await expect(dialog.getByRole("status")).toContainText("325,00");
  expect(await axeProblems(page)).toEqual([]);
  await dialog.getByRole("button", { name: "Emitir orden" }).click();
  await expect(toast(page)).toContainText("Orden de compra emitida.");

  await enter(page, "/sistema/compras/4", "Almacén");
  await page.getByRole("button", { name: "Anotar lo que llegó" }).click();
  await dialog.getByLabel(/PIN-02/).fill("7");
  await dialog.getByRole("button", { name: "Guardar y meter a almacén" }).click();
  await expect(page.getByText("Llegó una parte")).toBeVisible();
  await page.goto("/sistema/almacen");
  await expect(page.getByRole("row", { name: /PIN-02/ })).toContainText("10 galones");
});

test("no sale de almacén lo que está reservado para otra O.P.P.", async ({ page, expected }) => {
  expected.errors.push(/409/);
  await enter(page, "/sistema/almacen/4", "Almacén");
  await expect(page.getByRole("heading", { level: 1 })).toHaveText("Plancha de fibra de vidrio");
  await page.getByRole("button", { name: "Entregar material" }).click();
  const dialog = page.getByRole("dialog");
  await expect(dialog.getByLabel("O.P.P.")).toHaveValue("OPP-0209");
  await dialog.getByLabel("O.P.P.").selectOption("");
  await dialog.getByLabel("Cuánto se entrega").fill("11");
  await dialog.getByRole("button", { name: "Entregar", exact: true }).click();
  await expect(page.getByText("quedan 10 planchas sin reservar")).toBeVisible();
  await dialog.getByLabel("O.P.P.").selectOption("OPP-0209");
  await dialog.getByRole("button", { name: "Entregar", exact: true }).click();
  await expect(dialog).toHaveCount(0);
  await expect(page.getByText("Necesita 12 planchas, entregado 11")).toBeVisible();
});

test("proveedores: añadir uno y encontrarlo por lo que vende", async ({ page }) => {
  await enter(page, "/sistema/proveedores", "Compras");
  await page.getByRole("button", { name: "Añadir proveedor" }).click();
  const dialog = page.getByRole("dialog");
  await dialog.getByLabel("Nombre").fill("Pernos de Ensayo");
  await dialog.getByLabel("Qué vende").fill("Tornillería");
  await dialog.getByRole("button", { name: "Añadir proveedor" }).click();
  await expect(dialog).toHaveCount(0);
  await page.getByLabel("Buscar por nombre o por lo que vende").fill("tornilleria");
  await expect(page.getByRole("rowheader")).toHaveText(["Pernos de Ensayo"]);
});
