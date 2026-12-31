import { enter, expect, test, toast, undo } from "./base";

const mail = (page: import("@playwright/test").Page, subject: string) => page.locator(".mail").filter({ has: page.getByRole("heading", { name: subject }) });

test("rf02: el pedido de un correo se revisa, se completa y queda programado", async ({ page }) => {
  await enter(page, "/sistema/correo", "Planificación");
  await expect(page.getByText("no entra ni sale ningún correo real")).toBeVisible();
  await page.getByRole("button", { name: "Traer correos de ejemplo" }).click();
  const excel = mail(page, "Pedido PV-0501 con desglose");
  await expect(excel.getByText("Se leyó el desglose: 2 líneas.")).toBeVisible();
  await excel.getByRole("button", { name: /^Revisar el borrador/ }).click();

  await expect(page).toHaveURL(/\/sistema\/pedidos$/);
  await expect(page.getByLabel("Pedido de venta")).toHaveValue("PV-0501");
  await expect(page.getByText("4 correctas")).toBeVisible();
  await page.getByRole("button", { name: "Guardar y programar" }).click();
  /* La familia no viene en el correo: nadie la supone. */
  await expect(page.getByText("Elige la familia.")).toHaveCount(2);
  await page.getByLabel("Familia").nth(0).selectOption("fibra");
  await page.getByLabel("Familia").nth(1).selectOption("poste");
  await expect(page.getByText("Todo listo para programar.")).toBeVisible();
  await page.getByRole("button", { name: "Guardar y programar" }).click();
  await expect(page).toHaveURL(/\/sistema\/programa\?pedido=PV-0501$/);

  await page.getByRole("link", { name: "Correo" }).first().click();
  await expect(mail(page, "Pedido PV-0501 con desglose").getByText("Registrado", { exact: true })).toBeVisible();
  await expect(mail(page, "Pedido PV-0501 con desglose").getByRole("link", { name: "Ver PV-0501 en el programa" })).toBeVisible();
});

test("lo que lee la IA de prueba se avisa, no reemplaza en silencio y no guarda nada", async ({ page, api }) => {
  await enter(page, "/sistema/pedidos");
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
  await enter(page, "/sistema/correo");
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

test("los remitentes y el plazo del correo los pone supervisión, y el buzón sigue apagado", async ({ page }) => {
  await enter(page, "/sistema/ajustes?vista=correo");
  await expect(page.getByText("Buzón sin conectar")).toBeVisible();
  await expect(page.getByText("No hay remitentes.")).toBeVisible();
  const address = page.getByLabel("Remitente autorizado");
  await address.fill("cliente.example");
  await page.getByRole("button", { name: "Añadir remitente" }).click();
  await expect(page.getByText("Escribe una dirección completa")).toBeVisible();
  await expect(address).toBeFocused();
  await address.fill("Ventas@Cliente.example");
  await page.getByRole("button", { name: "Añadir remitente" }).click();
  const row = page.getByRole("row", { name: /ventas@cliente\.example/ });
  await expect(row).toContainText("Solo esa dirección");
  await expect(address).toHaveValue("");

  const days = page.getByLabel("Días que se guarda un correo");
  await expect(days).toHaveValue("");
  await days.fill("3");
  await page.getByRole("button", { name: "Guardar plazo" }).click();
  await expect(page.getByText("Escribe un número de 7 a 365.")).toBeVisible();
  await days.fill("30");
  await page.getByRole("button", { name: "Guardar plazo" }).click();
  await expect(toast(page)).toContainText("se borran a los 30 días");
  await page.reload();
  await expect(days).toHaveValue("30");

  await row.getByRole("button", { name: /^Quitar/ }).click();
  await expect(row).toHaveCount(0);
  await undo(page);
  await expect(row).toBeVisible();
  await page.goto("/sistema/correo");
  await expect(page.getByText("no entra ni sale ningún correo real")).toBeVisible();
});

test("planificación ve los remitentes, pero no los cambia", async ({ page, api }) => {
  await api("POST", "/mailbox/senders", { address: "@cliente.example" });
  await enter(page, "/sistema/ajustes?vista=correo", "Planificación");
  await expect(page.getByRole("row", { name: /@cliente\.example/ })).toContainText("Todas las direcciones de ese dominio");
  await expect(page.getByText("Los remitentes y el plazo los pone supervisión.")).toBeVisible();
  await expect(page.getByRole("button", { name: "Quitar" })).toHaveCount(0);
  await expect(page.getByLabel("Remitente autorizado")).toHaveCount(0);
});

test("rf09 y rf16: el aviso y el resumen se preparan sin enviar y se rehacen con el programa actual", async ({ page }) => {
  await enter(page, "/sistema/correo", "Planificación");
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
