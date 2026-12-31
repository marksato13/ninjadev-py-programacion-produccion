import { axeProblems, enter, expect, test, toast } from "./base";

test("una falla se avisa, se atiende y la máquina vuelve a funcionar", async ({ page }) => {
  await enter(page, "/sistema/mantenimiento", "Mantenimiento");
  await page.getByRole("button", { name: "Avisar de una falla" }).click();
  const dialog = page.getByRole("dialog");
  await dialog.getByLabel("Máquina", { exact: true }).selectOption({ label: "MAQ-02, Soldadora 1" });
  await dialog.getByLabel("Qué le pasa").fill("No enciende");
  await dialog.getByLabel("La máquina no se puede usar").check();
  expect(await axeProblems(page)).toEqual([]);
  await dialog.getByRole("button", { name: "Enviar aviso" }).click();
  await expect(toast(page)).toContainText("Aviso enviado a Mantenimiento.");
  await expect(dialog).toHaveCount(0);

  await page.getByRole("button", { name: "Máquinas", exact: true }).click();
  await expect(page.getByRole("row", { name: /MAQ-02/ })).toContainText("Parada");
  await page.getByRole("button", { name: "Por hacer" }).click();
  await page.getByRole("button", { name: "Empezar OM-0004" }).click();
  await page.getByRole("button", { name: "Terminar OM-0004" }).click();
  await dialog.getByLabel("Qué se hizo").fill("Fusible cambiado");
  await dialog.getByRole("button", { name: "Terminar trabajo" }).click();
  await expect(dialog).toHaveCount(0);
  await page.getByRole("button", { name: "Máquinas", exact: true }).click();
  await expect(page.getByRole("row", { name: /MAQ-02/ })).toContainText("Funciona");

  await page.getByRole("button", { name: "Programar preventivo de MAQ-01" }).click();
  await dialog.getByLabel("Qué hay que hacer").fill("Afilar y engrasar");
  await dialog.getByRole("button", { name: "Programar preventivo" }).click();
  await expect(page.getByRole("row", { name: /MAQ-01/ })).toContainText("OM-0005");
});

test("Gerencia ve cada área y dónde está cada pedido", async ({ page }) => {
  await enter(page, "/sistema/gerencia", "Gerencia");
  await expect(page.getByRole("heading", { level: 3 })).toHaveText(["Ventas", "Producción", "Almacén y Compras", "Calidad", "Despacho e instalación", "Mantenimiento"]);
  await expect(page.getByRole("row", { name: /PV-0407/ })).toContainText("40 de 100");
  await page.getByRole("button", { name: "7 días" }).click();
  await expect(page.getByRole("heading", { name: "Pedidos por entregar" })).toBeVisible();
  await page.getByRole("link", { name: "Ver máquinas" }).click();
  await expect(page.getByRole("heading", { level: 1, name: "Mantenimiento" })).toBeVisible();
  /* Gerencia mira y no toca. */
  await expect(page.getByRole("button", { name: "Avisar de una falla" })).toHaveCount(0);
});
