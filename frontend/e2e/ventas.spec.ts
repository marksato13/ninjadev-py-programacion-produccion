import { axeProblems, enter, expect, test, toast } from "./base";

test("rn06: de la solicitud a la cotización, y de la cotización al pedido", async ({ page }) => {
  test.slow();
  await enter(page, "/sistema/solicitudes", "Ventas");
  await page.getByRole("link", { name: "Cotizar a Bruno Salas" }).click();
  const dialog = page.getByRole("dialog");
  await expect(dialog.getByLabel("Nombre del cliente nuevo")).toHaveValue("Condominio Los Ficus (ejemplo)");
  await expect(dialog.getByLabel("Producto")).toHaveValue("Reductores de velocidad");
  await dialog.getByRole("button", { name: "Guardar borrador" }).click();
  await expect(dialog.getByText("Este dato falta.")).toHaveCount(2);
  await dialog.getByLabel("Cantidad").fill("4");
  await dialog.getByLabel("Precio sin impuesto").fill("250.5");
  await expect(dialog.getByRole("status")).toContainText("1.002,00");
  expect(await axeProblems(page)).toEqual([]);
  await dialog.getByRole("button", { name: "Guardar borrador" }).click();
  await expect(toast(page)).toContainText("Cotización guardada como borrador.");

  await page.getByRole("link", { name: "COT-0005" }).click();
  await expect(page.getByRole("article")).toContainText("1.182,36");
  await page.getByRole("button", { name: "Marcar como enviada" }).click();
  await page.getByRole("button", { name: "El cliente aceptó" }).click();
  await expect(page.getByText("Aceptada, falta su pedido")).toBeVisible();

  await enter(page, "/sistema/pedidos");
  await page.getByRole("button", { name: "Usar COT-0005" }).click();
  await expect(page.getByLabel("Cotización (opcional)")).toHaveValue("COT-0005");
  await expect(page.getByLabel("Cantidad")).toHaveValue("4");
  await page.getByLabel("Pedido de venta").fill("PV-0777");
  await page.getByLabel("Fecha comercial").fill("2026-12-21");
  await page.getByLabel("O.P.P.", { exact: true }).fill("OPP-0777");
  await page.getByLabel("Familia").selectOption({ index: 1 });
  await page.getByLabel("Pega aquí las filas desde Excel").fill("OPP-0777\tReductores de velocidad\t4\tGENERALES\tEmbalaje\t5\tunidad");
  await expect(page.getByText("Todo listo para programar.")).toBeVisible();
  await page.getByRole("button", { name: "Guardar y programar" }).click();
  await expect(toast(page)).toContainText("PV-0777 guardado y programado.");

  await enter(page, "/sistema/cotizaciones/5", "Ventas");
  await expect(page.getByRole("link", { name: "PV-0777" })).toBeVisible();
});

test("una cotización sin venta guarda el motivo y pasa a cerradas", async ({ page }) => {
  await enter(page, "/sistema/cotizaciones/3", "Ventas");
  await page.getByRole("button", { name: "No aceptó" }).click();
  await page.getByRole("dialog").getByLabel("Por qué").fill("Eligió otro material");
  await page.getByRole("dialog").getByRole("button", { name: "Guardar motivo" }).click();
  await expect(page.getByText("No se aceptó: Eligió otro material")).toBeVisible();
  await page.goto("/sistema/cotizaciones");
  await page.getByRole("button", { name: /^Cerradas/ }).click();
  await expect(page.getByRole("row", { name: /COT-0003/ })).toContainText("No aceptada");
});

test("clientes: añadir uno, su contacto y encontrarlo por el contacto", async ({ page, expected }) => {
  expected.errors.push(/422/);
  await enter(page, "/sistema/clientes", "Ventas");
  await page.getByRole("button", { name: "Añadir cliente" }).click();
  const dialog = page.getByRole("dialog");
  await dialog.getByLabel("Nombre").fill("Cliente de ensayo");
  await dialog.getByRole("button", { name: "Añadir cliente" }).click();
  await page.getByRole("button", { name: "Añadir contacto a Cliente de ensayo" }).click();
  await dialog.getByLabel("Nombre").fill("Contacto de ensayo");
  await dialog.getByRole("button", { name: "Añadir contacto" }).click();
  await expect(page.getByText("Escribe un correo o un teléfono del contacto.")).toBeVisible();
  await dialog.getByLabel("Teléfono").fill("000 000 009");
  await dialog.getByRole("button", { name: "Añadir contacto" }).click();
  await expect(dialog).toHaveCount(0);
  await page.getByLabel("Buscar por cliente o contacto").fill("contacto ensayo");
  await expect(page.getByRole("heading", { level: 2 })).toHaveText(["Cliente de ensayo"]);
});

test("rnf03: quien no es de ventas no ve las cotizaciones", async ({ page }) => {
  await enter(page, "/sistema/cotizaciones", "Compras");
  await expect(page.getByRole("table")).toHaveCount(0);
});
