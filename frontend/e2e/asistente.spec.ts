import { readFileSync } from "node:fs";

import { enter, expect, test, toast, undo } from "./base.ts";

const axe = readFileSync(new URL("../node_modules/axe-core/axe.min.js", import.meta.url), "utf8");
const bot = { name: "Abrir el asistente" };

test("rnf01: el asistente responde con datos del programa y abre la ficha", async ({ page }) => {
  await enter(page);
  await page.getByRole("button", bot).click();
  const panel = page.getByRole("region", { name: "Asistente" });
  await expect(panel.getByLabel("Pregunta o encargo")).toBeFocused();
  await panel.getByRole("button", { name: "¿Qué hay que atender?" }).click();
  await expect(panel.getByText(/Hay \d+ O\.P\.P\. por atender/)).toBeVisible();
  await panel.getByLabel("Pregunta o encargo").fill("¿cuándo termina OPP-0208?");
  await page.keyboard.press("Enter");
  await panel.getByRole("button", { name: /^OPP-0208, / }).last().click();
  await expect(page.getByRole("dialog")).toContainText("OPP-0208");
  await page.keyboard.press("Escape");
  await expect(panel).toBeVisible();
  await panel.getByLabel("Pregunta o encargo").focus();
  await page.keyboard.press("Escape");
  await expect(panel).toBeHidden();
  await expect(page.getByRole("button", bot)).toBeFocused();
});

test("anotar avance no guarda nada hasta confirmarlo, y se deshace", async ({ page, api }) => {
  type Plan = { version: number; progress: { block: number; pct: number }[] };
  const plan = async () => (await (await api("GET", "/plan")).json()) as Plan;
  await enter(page);
  const before = await plan();
  await page.getByRole("button", bot).click();
  const panel = page.getByRole("region", { name: "Asistente" });
  await panel.getByLabel("Pregunta o encargo").fill("anota 35 % en OPP-0208");
  await panel.getByRole("button", { name: "Preguntar" }).click();
  const save = panel.getByRole("button", { name: "Guardar 35 %" });
  const options = panel.locator(".exchange").last().getByRole("button");
  await expect(options.first()).toBeVisible();
  /* Con varias actividades pregunta cuál, sin elegir por su cuenta. */
  if (!(await save.isVisible())) await options.first().click();
  await expect(save).toBeVisible();
  expect((await plan()).version).toBe(before.version);
  await save.click();
  await expect(toast(page)).toContainText("Avance guardado.");
  await expect(save).toBeHidden();
  expect((await plan()).progress.filter((p) => p.pct === 35).length).toBe(before.progress.filter((p) => p.pct === 35).length + 1);
  await undo(page);
  await expect.poll(async () => JSON.stringify((await plan()).progress)).toBe(JSON.stringify(before.progress));
});

test("si otra persona cambia lo mismo, avisa antes de guardar", async ({ page, api }) => {
  await enter(page);
  await page.getByRole("button", bot).click();
  const panel = page.getByRole("region", { name: "Asistente" });
  await panel.getByRole("button", { name: "¿Qué está en espera?" }).click();
  const close = panel.getByRole("button", { name: /^Cerrar la espera de/ });
  await expect(close.first()).toBeVisible();
  const { waits } = (await (await api("GET", "/plan")).json()) as { waits: { id: number; closed: string | null }[] };
  const seen = await page.request.get("/api/plan/version");
  expect(seen.ok()).toBe(true);
  expect((await api("POST", `/waits/${waits.find((w) => w.closed === null)!.id}/close`)).ok).toBe(true);
  const loaded = page.waitForResponse((r) => r.url().endsWith("/api/plan"));
  await loaded;
  await close.first().click();
  await expect(panel.getByText(/El programa cambió mientras tanto/)).toBeVisible();
});

test("se desactiva, se recuerda en el equipo y se vuelve a activar desde la cuenta", async ({ page }) => {
  await enter(page);
  await page.getByRole("button", bot).click();
  await page.getByRole("button", { name: "Desactivar", exact: true }).click();
  await expect(page.locator(".assistant")).toHaveCount(0);
  await page.reload();
  await expect(page.getByRole("button", { name: /^Avisos/ })).toBeVisible();
  await expect(page.locator(".assistant")).toHaveCount(0);
  await page.locator(".user-btn").click();
  await page.getByRole("button", { name: "Activar el asistente" }).click();
  await expect(page.getByRole("button", bot)).toBeVisible();
});

for (const width of [360, 1440]) {
  test(`el asistente abierto cabe y cumple accesibilidad a ${width} px`, async ({ page }) => {
    await page.setViewportSize({ width, height: 800 });
    await enter(page, "/sistema/pedidos");
    /* Cerrado no tapa el botón de guardar cuando la barra está fija. */
    const button = (await page.locator(".bot").boundingBox())!;
    if (width > 700) expect(button.y + button.height).toBeLessThan((await page.locator(".confirm-bar").boundingBox())!.y);
    await page.getByRole("button", bot).click();
    await page.getByRole("button", { name: "¿Dónde hay espacio?" }).click();
    const panel = (await page.locator(".assistant-panel").boundingBox())!;
    expect(panel.x).toBeGreaterThanOrEqual(0);
    expect(panel.x + panel.width).toBeLessThanOrEqual(width);
    expect(panel.y).toBeGreaterThan(60);
    expect(await page.evaluate(() => document.documentElement.scrollWidth)).toBeLessThanOrEqual(width);
    await page.evaluate(axe);
    const found = await page.evaluate(async () => {
      const run = (window as unknown as { axe: { run: (o: object) => Promise<{ violations: { id: string; nodes: { html: string }[] }[] }> } }).axe.run;
      return (await run({ runOnly: ["wcag2a", "wcag2aa", "wcag21a", "wcag21aa", "wcag22aa", "best-practice"] })).violations.map((v) => `${v.id}: ${v.nodes[0].html.slice(0, 160)}`);
    });
    expect(found).toEqual([]);
  });
}
