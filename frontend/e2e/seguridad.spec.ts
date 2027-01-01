import { createHmac } from "node:crypto";

import { axeProblems, enter, expect, test, toast } from "./base";

/** El código de una app de verificación (RFC 6238), `ahead` pasos después de ahora. */
function code(secret: string, ahead = 0) {
  const bits = [...secret].map((c) => "ABCDEFGHIJKLMNOPQRSTUVWXYZ234567".indexOf(c).toString(2).padStart(5, "0")).join("");
  const step = Buffer.alloc(8);
  step.writeBigUInt64BE(BigInt(Math.floor(Date.now() / 30_000) + ahead));
  const digest = createHmac("sha1", Buffer.from(bits.match(/.{8}/g)!.map((b) => parseInt(b, 2)))).update(step).digest();
  return String((digest.readUInt32BE(digest[19] & 15) & 0x7fffffff) % 1_000_000).padStart(6, "0");
}

test("rnf03: recuperar la contraseña con un enlace y entrar con código del teléfono", async ({ page, browser, baseURL, api, expected }) => {
  test.slow();
  expected.errors.push(/4\d\d/);
  const user = `segura.${Date.now()}`;
  await api("POST", "/users", { user, name: "Persona segura", role: "planificacion", password: "clave-olvidada-1" });
  await enter(page, "/sistema/ajustes?vista=cuentas");
  await page.getByRole("button", { name: `Editar ${user}` }).click();
  await page.getByRole("button", { name: "Crear enlace de recuperación" }).click();
  const link = await page.getByLabel(`Enlace para ${user}`).inputValue();
  expect(await axeProblems(page)).toEqual([]);

  const context = await browser.newContext({ baseURL, viewport: { width: 390, height: 844 } });
  const other = await context.newPage();
  await other.goto(link);
  const save = other.getByRole("button", { name: "Guardar la contraseña" });
  const fill = async (next: string, again: string) => {
    await other.getByLabel("Contraseña nueva", { exact: true }).fill(next);
    await other.getByLabel("Repite la contraseña nueva").fill(again);
    await save.click();
  };
  await fill("clave-recuperada", "clave-distinta-1");
  await expect(other.getByText("Las dos contraseñas no coinciden.")).toBeVisible();
  const [title, theme] = await Promise.all([other.locator("h1").evaluate((h) => { const range = document.createRange(); range.selectNodeContents(h); return range.getBoundingClientRect().right; }), other.locator(".gate > button").first().evaluate((b) => b.getBoundingClientRect().left)]);
  expect(title).toBeLessThan(theme);
  expect(await axeProblems(other)).toEqual([]);
  await fill("clave-recuperada", "clave-recuperada");
  await other.getByRole("link", { name: "Ir a iniciar sesión" }).click();

  const username = other.getByLabel("Usuario");
  const password = other.getByLabel("Contraseña", { exact: true });
  await username.fill(user);
  await password.fill("clave-recuperada");
  await password.press("Enter");
  const menu = async () => {
    await other.getByRole("button", { name: "Persona segura" }).click();
    await other.getByRole("button", { name: "Verificación en dos pasos" }).click();
  };
  await menu();
  const dialog = other.getByRole("dialog");
  await dialog.getByLabel("Tu contraseña actual").fill("clave-recuperada");
  await dialog.getByRole("button", { name: "Configurar mi teléfono" }).click();
  await expect(dialog.getByRole("img", { name: "Código QR para tu app de verificación" })).toBeVisible();
  await dialog.getByText("No puedo escanearlo").click();
  const secret = (await dialog.locator("code.secret").innerText()).replaceAll(" ", "");
  expect(await axeProblems(other)).toEqual([]);
  expect(await other.evaluate(() => document.documentElement.scrollWidth <= innerWidth)).toBe(true);
  await dialog.getByLabel("Código de 6 números").fill(code(secret));
  await dialog.getByRole("button", { name: "Activar" }).click();
  await expect(dialog.getByRole("listitem")).toHaveCount(10);
  const spare = await dialog.getByRole("listitem").first().innerText();
  expect(await axeProblems(other)).toEqual([]);
  await dialog.getByRole("button", { name: "Ya los guardé" }).click();

  const leave = async () => {
    await other.getByRole("button", { name: "Persona segura" }).click();
    await other.getByRole("button", { name: "Cerrar sesión" }).click();
    await expect(other).toHaveURL(/\/acceso/);
  };
  for (const proof of [() => code(secret, 1), () => spare]) {
    await leave();
    await username.fill(user);
    await password.fill("clave-recuperada");
    await password.press("Enter");
    const field = other.getByLabel("Código de verificación");
    await expect(field).toBeFocused();
    expect(await axeProblems(other)).toEqual([]);
    await field.fill("no-vale");
    await field.press("Enter");
    await expect(other.getByText("Ese código no vale o ya se usó.")).toBeVisible();
    await field.fill(proof());
    await field.press("Enter");
    await expect(other).toHaveURL(/\/sistema/);
  }

  await menu();
  await expect(dialog.getByText("Te quedan 9 códigos")).toBeVisible();
  await dialog.getByLabel("Tu contraseña actual").fill("clave-recuperada");
  await dialog.getByRole("button", { name: "Quitar la verificación" }).click();
  await expect(toast(other)).toContainText("Ya entras solo con tu contraseña.");

  await other.goto(link);
  await fill("clave-recuperada-2", "clave-recuperada-2");
  await expect(other.getByText("Este enlace ya se usó o caducó.")).toBeVisible();
  await other.goto("/acceso/clave");
  await expect(other.getByText("A este enlace le falta una parte.")).toBeVisible();
  await context.close();
});

test("rnf03: un cargo que pide los dos pasos no entra hasta activarlos", async ({ page, browser, baseURL, api, expected }) => {
  expected.errors.push(/4\d\d/);
  const user = `obligada.${Date.now()}`;
  await api("POST", "/users", { user, name: "Persona obligada", role: "mantenimiento", password: "clave-obligada-1" });
  await enter(page, "/sistema/ajustes?vista=permisos", "Administración");
  await page.getByLabel("Cargo", { exact: true }).selectOption({ label: "Mantenimiento" });
  const box = page.getByRole("checkbox", { name: "Pedir la verificación en dos pasos" });
  const save = page.getByRole("button", { name: "Guardar los permisos de Mantenimiento" });
  await box.check();
  await save.click();
  await expect(toast(page)).toContainText("Mantenimiento: permisos guardados.");
  expect(await axeProblems(page)).toEqual([]);

  const context = await browser.newContext({ baseURL, viewport: { width: 390, height: 844 } });
  const other = await context.newPage();
  await other.goto("/sistema/mantenimiento");
  await other.getByLabel("Usuario").fill(user);
  await other.getByLabel("Contraseña", { exact: true }).fill("clave-obligada-1");
  await other.getByLabel("Contraseña", { exact: true }).press("Enter");
  await expect(other.getByRole("heading", { level: 1 })).toHaveText("Falta un paso");
  expect(await axeProblems(other)).toEqual([]);
  expect(await other.evaluate(() => document.documentElement.scrollWidth <= innerWidth)).toBe(true);
  await other.getByRole("button", { name: "Configurar la verificación" }).click();
  const dialog = other.getByRole("dialog");
  await dialog.getByLabel("Tu contraseña actual").fill("clave-obligada-1");
  await dialog.getByRole("button", { name: "Configurar mi teléfono" }).click();
  await dialog.getByText("No puedo escanearlo").click();
  const secret = (await dialog.locator("code.secret").innerText()).replaceAll(" ", "");
  await dialog.getByLabel("Código de 6 números").fill(code(secret));
  await dialog.getByRole("button", { name: "Activar" }).click();
  await dialog.getByRole("button", { name: "Ya los guardé" }).click();
  await expect(other.getByRole("heading", { level: 1 })).toHaveText("Mantenimiento");
  await context.close();

  /* Los cargos no son datos de ejemplo: se dejan como estaban. */
  await box.uncheck();
  await save.click();
  await expect(save).toBeDisabled();
});
