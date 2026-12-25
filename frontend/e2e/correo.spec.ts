import { enter, expect, test, toast } from "./base";

const mail = (page: import("@playwright/test").Page, subject: string) => page.locator(".mail").filter({ has: page.getByRole("heading", { name: subject }) });

test("rf02: el pedido de un correo se revisa, se completa y queda programado", async ({ page }) => {
  await enter(page, "/correo", "Planificación");
  await expect(page.getByText("no entra ni sale ningún correo real")).toBeVisible();
  await page.getByRole("button", { name: "Traer correos de ejemplo" }).click();
  const excel = mail(page, "Pedido PV-0501 con desglose");
  await expect(excel.getByText("Se leyó el desglose: 2 líneas.")).toBeVisible();
  await excel.getByRole("button", { name: /^Revisar el borrador/ }).click();

  await expect(page).toHaveURL(/\/pedidos$/);
  await expect(page.getByLabel("Pedido de venta")).toHaveValue("PV-0501");
  await expect(page.getByText("4 correctas")).toBeVisible();
  await page.getByRole("button", { name: "Guardar y programar" }).click();
  /* La familia no viene en el correo: nadie la supone. */
  await expect(page.getByText("Elige la familia.")).toHaveCount(2);
  await page.getByLabel("Familia").nth(0).selectOption("fibra");
  await page.getByLabel("Familia").nth(1).selectOption("poste");
  await expect(page.getByText("Todo listo para programar.")).toBeVisible();
  await page.getByRole("button", { name: "Guardar y programar" }).click();
  await expect(page).toHaveURL(/\/programa\?pedido=PV-0501$/);

  await page.getByRole("link", { name: "Correo" }).first().click();
  await expect(mail(page, "Pedido PV-0501 con desglose").getByText("Registrado", { exact: true })).toBeVisible();
  await expect(mail(page, "Pedido PV-0501 con desglose").getByRole("link", { name: "Ver PV-0501 en el programa" })).toBeVisible();
});

test("lo que lee la IA de prueba se avisa, no reemplaza en silencio y no guarda nada", async ({ page, api }) => {
  await enter(page, "/pedidos");
  await page.getByLabel("Pedido de venta").fill("PV-0999");
  await page.getByRole("link", { name: "Correo" }).first().click();
  await page.getByRole("button", { name: "Traer correos de ejemplo" }).click();
  await mail(page, "Pedido urgente para obra").getByRole("button", { name: /^Revisar el borrador/ }).click();
  await expect(page.getByText("Lo leyó la IA de prueba y puede equivocarse.")).toBeVisible();
  await expect(page.getByLabel("Pedido de venta")).toHaveValue("PV-0502");
  await expect(page.getByLabel("Cantidad").nth(1)).toHaveValue("15");
  await toast(page).getByRole("button", { name: "Deshacer" }).click();
  await expect(page.getByLabel("Pedido de venta")).toHaveValue("PV-0999");
  const plan = (await (await api("GET", "/plan")).json()) as { orders: { number: string }[] };
  expect(plan.orders.some((o) => o.number === "PV-0502")).toBe(false);
});

test("rf17: la hoja del día siguiente se prepara y un correo se descarta y se recupera", async ({ page }) => {
  await enter(page, "/correo");
  await page.getByRole("button", { name: "Preparar ahora Hoja del día siguiente" }).click();
  await expect(page.getByRole("heading", { name: "Trabajo del miércoles 02/12/2026" })).toBeVisible();
  await page.getByText("Leer el texto de Trabajo del miércoles").click();
  await expect(page.getByText("08:00 a 11:30: OPP-0206")).toBeVisible();
  await page.getByRole("button", { name: "Traer correos de ejemplo" }).click();
  const other = mail(page, "Consulta sobre horario de recepción");
  await expect(other.getByText("No se reconoció un pedido.")).toBeVisible();
  await other.getByRole("button", { name: /^Descartar/ }).click();
  await expect(other.getByText("Descartado", { exact: true })).toBeVisible();
  await other.getByRole("button", { name: /^Recuperar/ }).click();
  await expect(other.getByText("Pendiente", { exact: true })).toBeVisible();
});

test("rf09 y rf16: el aviso y el resumen se preparan sin enviar y se rehacen con el programa actual", async ({ page }) => {
  await enter(page, "/correo", "Planificación");
  await page.getByRole("button", { name: "Preparar ahora Aviso de O.P.P. en riesgo" }).click();
  const risks = mail(page, "7 O.P.P. por atender, martes 01/12");
  await expect(risks.getByText("No se envió.")).toBeVisible();
  await risks.getByText("Leer el texto").click();
  await expect(risks.getByText("OPP-0211, pedido PV-0413")).toBeVisible();
  await page.getByRole("button", { name: "Preparar ahora Resumen de la semana" }).click();
  const week = mail(page, "Resumen de la semana del 30/11 al 06/12/2026");
  await week.getByText("Leer el texto").click();
  await expect(week.getByText("Cumplimiento del plan: 0,91")).toBeVisible();
  await page.getByRole("button", { name: "Rehacer con el programa actual Resumen de la semana" }).click();
  await expect(week).toHaveCount(1);
});
