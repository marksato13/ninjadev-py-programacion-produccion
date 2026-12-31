import { enter, expect, test, type Api } from "./base";

type Plan = { blocks: { id: string; line: string }[] };

const ok = async (api: Api, method: string, path: string, body?: unknown) => {
  const response = await api(method, path, body);
  expect(response.ok, `${method} ${path}: ${response.status}`).toBe(true);
  return response.json();
};

test("un pedido recorre todas las áreas, de la web pública a la obra terminada", async ({ page, api }) => {
  test.slow();
  const dialog = page.getByRole("dialog");

  /* Público: pide un producto. */
  await page.goto("/productos/guardavias-metalicos");
  await page.getByRole("link", { name: "Cotizar este producto" }).click();
  await page.getByLabel("Nombre").fill("Persona Inventada");
  await page.getByLabel("Teléfono").fill("000 000 000");
  await page.getByLabel("Qué necesitas").fill("6 tramos con terminales.");
  await page.getByRole("button", { name: "Enviar solicitud" }).click();
  await expect(page.getByRole("heading", { name: "Recibimos tu solicitud" })).toBeVisible();

  /* Ventas: cotiza y anota que se aceptó. */
  await enter(page, "/sistema/solicitudes", "Ventas");
  await page.getByRole("link", { name: "Cotizar a Persona Inventada" }).click();
  await dialog.getByLabel("Nombre del cliente nuevo").fill("Cliente del recorrido");
  await dialog.getByLabel("Cantidad").fill("6");
  await dialog.getByLabel("Precio sin impuesto").fill("100");
  await dialog.getByRole("button", { name: "Guardar borrador" }).click();
  await page.getByRole("link", { name: "COT-0005" }).click();
  await page.getByRole("button", { name: "Marcar como enviada" }).click();
  await page.getByRole("button", { name: "El cliente aceptó" }).click();
  await expect(page.getByText("Aceptada, falta su pedido")).toBeVisible();

  /* Planificación: registra el pedido y se programa. */
  await enter(page, "/sistema/pedidos", "Planificación");
  await page.getByRole("button", { name: "Usar COT-0005" }).click();
  await page.getByLabel("Pedido de venta").fill("PV-0888");
  await page.getByLabel("Fecha comercial").fill("2026-12-21");
  await page.getByLabel("O.P.P.", { exact: true }).fill("OPP-0888");
  await page.getByLabel("Familia").selectOption({ index: 1 });
  await page.getByLabel("Pega aquí las filas desde Excel").fill("OPP-0888\tGuardavías metálicos\t6\tGENERALES\tEmbalaje\t5\tunidad");
  await page.getByRole("button", { name: "Guardar y programar" }).click();
  await expect(page.locator(".toast")).toContainText("PV-0888 guardado y programado.");

  /* Producción: termina su trabajo y lo entrega a almacén. */
  const { blocks } = (await ok(api, "GET", "/plan")) as Plan;
  const own = blocks.filter((b) => b.line === "OPP-0888");
  expect(own.length).toBeGreaterThan(0);
  for (const block of own) await ok(api, "PUT", `/blocks/${block.id}/progress`, { pct: 100 });
  await ok(api, "POST", "/lines/OPP-0888/deliveries", { quantity: 6 });

  /* Sin la revisión de Calidad no hay nada que despachar. */
  await enter(page, "/sistema/despachos", "Despacho e instalación");
  await expect(page.getByRole("button", { name: "Programar salida de PV-0409" })).toBeVisible();
  await expect(page.getByRole("button", { name: "Programar salida de PV-0888" })).toHaveCount(0);

  await enter(page, "/sistema/calidad", "Calidad");
  await page.getByRole("button", { name: "Inspeccionar OPP-0888" }).click();
  await dialog.getByLabel("Unidades revisadas").fill("6");
  await dialog.getByLabel("Unidades que pasan").fill("6");
  /* El primer selector es la O.P.P., ya elegida. */
  for (const point of (await dialog.getByRole("combobox").all()).slice(1)) await point.selectOption("si");
  await dialog.getByRole("button", { name: "Guardar inspección" }).click();
  await expect(dialog).toHaveCount(0);

  /* Gerencia lo ve aprobado y sin entregar. */
  await enter(page, "/sistema/gerencia", "Gerencia");
  await expect(page.getByRole("row", { name: /PV-0888, Cliente del recorrido/ })).toContainText("0 de 6");

  /* Despacho e instalación: sale, llega y se instala. */
  await enter(page, "/sistema/despachos", "Despacho e instalación");
  await page.getByRole("button", { name: "Programar salida de PV-0888" }).click();
  await dialog.getByLabel("Dirección").fill("Calle de Ensayo 5");
  await dialog.getByLabel("Quién recibe").fill("Persona Inventada");
  await dialog.getByRole("button", { name: "Programar salida" }).click();
  await page.getByRole("link", { name: "DES-0003" }).click();
  await page.getByRole("button", { name: "Marcar que salió" }).click();
  await page.getByRole("button", { name: "Anotar entrega" }).click();
  await dialog.getByRole("button", { name: "Guardar entrega" }).click();
  await page.getByRole("button", { name: "Programar instalación" }).click();
  await dialog.getByLabel("Cuadrilla").selectOption("Cuadrilla 2");
  await dialog.getByRole("button", { name: "Programar instalación" }).click();
  await page.getByRole("link", { name: "Ver instalaciones" }).click();
  await page.getByRole("button", { name: "Empezar INS-0002" }).click();
  await page.getByRole("button", { name: "Terminar INS-0002" }).click();
  await dialog.getByLabel("Quién dio la conformidad").fill("Persona Inventada");
  await dialog.getByRole("button", { name: "Terminar instalación" }).click();
  await expect(dialog).toHaveCount(0);

  /* Ya no está entre los pedidos por entregar. */
  await enter(page, "/sistema/gerencia", "Gerencia");
  await expect(page.getByRole("row", { name: /PV-0407/ })).toBeVisible();
  await expect(page.getByRole("row", { name: /PV-0888/ })).toHaveCount(0);
});
