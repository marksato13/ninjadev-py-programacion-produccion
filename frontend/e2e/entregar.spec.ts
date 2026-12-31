import { axeProblems, enter, expect, test, toast } from "./base";

test("lo que aprueba Calidad se despacha, se entrega y se instala", async ({ page }) => {
  test.slow();
  await enter(page, "/sistema/calidad", "Calidad");
  await page.getByRole("button", { name: "Inspeccionar OPP-0201" }).click();
  const dialog = page.getByRole("dialog");
  await dialog.getByLabel("Unidades revisadas").fill("10");
  await dialog.getByLabel("Unidades que pasan").fill("9");
  /* Los puntos de concreto no salen en un producto de fibra. */
  await expect(dialog.getByLabel("Sin fisuras a simple vista")).toHaveCount(0);
  await dialog.getByLabel("Medidas según el plano").selectOption("si");
  await dialog.getByLabel("Sin golpes ni rebabas").selectOption("si");
  await dialog.getByLabel("Lámina sin burbujas").selectOption("no");
  await dialog.getByLabel("Qué tienen las que no pasan").fill("Burbuja en una esquina");
  expect(await axeProblems(page)).toEqual([]);
  await dialog.getByRole("button", { name: "Guardar inspección" }).click();
  await expect(toast(page)).toContainText("OPP-0201: 9 de 10 aprobadas.");
  await expect(dialog).toHaveCount(0);

  await page.getByRole("button", { name: "No conformidades" }).click();
  await page.getByRole("button", { name: "Decidir NC-0003" }).click();
  await dialog.getByLabel("Qué se hizo con ellas").selectOption("aceptado");
  await dialog.getByLabel("Explicación").fill("No se nota a la distancia de uso");
  await dialog.getByRole("button", { name: "Cerrar no conformidad" }).click();
  await expect(page.getByRole("row", { name: /NC-0003/ })).toContainText("Aceptado así");

  await enter(page, "/sistema/despachos", "Despacho e instalación");
  await page.getByRole("button", { name: "Programar salida de PV-0409" }).click();
  await dialog.getByLabel("Dirección").fill("Calle de Ensayo 5");
  await dialog.getByLabel("Quién recibe").fill("Persona de ensayo");
  await expect(dialog.getByLabel(/OPP-0201/)).toHaveValue("8");
  await dialog.getByRole("button", { name: "Programar salida" }).click();
  await expect(dialog).toHaveCount(0);
  await page.getByRole("link", { name: "DES-0003" }).click();
  await page.getByRole("button", { name: "Marcar que salió" }).click();
  await page.getByRole("button", { name: "Anotar entrega" }).click();
  await dialog.getByRole("button", { name: "Guardar entrega" }).click();
  await expect(page.getByText(/a Persona de ensayo/)).toBeVisible();
  await page.getByRole("button", { name: "Programar instalación" }).click();
  await dialog.getByLabel("Cuadrilla").selectOption("Cuadrilla 2");
  await dialog.getByRole("button", { name: "Programar instalación" }).click();
  await expect(dialog).toHaveCount(0);
  await page.getByRole("link", { name: "Ver instalaciones" }).click();
  await page.getByRole("button", { name: "Empezar INS-0002" }).click();
  await page.getByRole("button", { name: "Terminar INS-0002" }).click();
  await dialog.getByLabel("Quién dio la conformidad").fill("Persona de ensayo");
  await dialog.getByRole("button", { name: "Terminar instalación" }).click();
  await expect(dialog).toHaveCount(0);
  await page.getByRole("button", { name: "Cerradas" }).click();
  await expect(page.getByRole("listitem").filter({ hasText: "INS-0002" })).toContainText("Terminada");
});

test("una salida sin unidades no se programa y la cuadrilla ocupada se avisa", async ({ page, expected }) => {
  expected.errors.push(/409/);
  await enter(page, "/sistema/despachos", "Despacho e instalación");
  await page.getByRole("button", { name: "Programar salida de PV-0407" }).click();
  const dialog = page.getByRole("dialog");
  await dialog.getByLabel(/OPP-0198/).fill("0");
  await dialog.getByLabel("Dirección").fill("Calle de Ensayo 5");
  await dialog.getByRole("button", { name: "Programar salida" }).click();
  await expect(page.getByText("Escribe cuánto sale de alguna O.P.P.")).toBeVisible();
  await page.goto("/sistema/despachos/2");
  await page.getByRole("button", { name: "Programar instalación" }).click();
  await dialog.getByLabel("Cuadrilla").selectOption("Cuadrilla 1");
  await dialog.getByRole("button", { name: "Programar instalación" }).click();
  await expect(page.getByText("Cuadrilla 1 ya tiene INS-0001 en esos días.")).toBeVisible();
});
