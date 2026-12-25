import { readFileSync } from "node:fs";
import { createRequire } from "node:module";

import { enter, expect, test, toast } from "./base";

const axe = readFileSync(createRequire(import.meta.url).resolve("axe-core/axe.min.js"), "utf8");
const SCREENS = ["/", "/correo", "/pedidos", "/programa", "/reprogramar", "/reprogramar?vista=esperas", "/personas", "/hoja", "/avance", "/ajustes", "/ajustes?vista=feriados", "/ajustes?vista=catalogo", "/ajustes?vista=correo", "/ajustes?vista=cuentas"];

test("cada acceso directo del inicio abre su pantalla", async ({ page }) => {
  await enter(page);
  const doors = page.getByRole("navigation", { name: "Accesos directos" }).getByRole("link");
  await expect(doors).toHaveCount(6);
  for (let i = 0; i < 6; i++) {
    const href = await doors.nth(i).getAttribute("href");
    await doors.nth(i).click();
    await expect(page).toHaveURL(new RegExp(`${href}$`));
    await expect(page.getByRole("navigation", { name: "Principal" }).locator("[aria-current=page]")).toHaveAttribute("href", href!);
    await page.goto("/");
  }
});

test("buscar con el teclado, sin tildes, y abrir la ficha", async ({ page }) => {
  await enter(page);
  const box = page.getByRole("searchbox");
  /* El atajo existe cuando la página termina de cargar su código. */
  await expect(async () => {
    await page.keyboard.press("Control+k");
    await expect(box).toBeFocused({ timeout: 300 });
  }).toPass();
  await box.fill("SENAL grande");
  await box.press("Enter");
  await expect(page.getByRole("dialog", { name: "OPP-0205" })).toBeVisible();
  await page.keyboard.press("Escape");
  await expect(page.getByRole("dialog")).toHaveCount(0);
  await page.keyboard.press("Control+k");
  await box.fill("zzz");
  await expect(page.getByText(/Nada coincide con «zzz»/)).toBeVisible();
});

test("los avisos llevan a donde se resuelven", async ({ page }) => {
  await enter(page);
  await page.getByRole("button", { name: "Avisos: 3" }).click();
  await page.getByRole("region", { name: "Avisos" }).getByRole("link", { name: /en espera/ }).click();
  await expect(page.getByRole("heading", { name: "En espera ahora (2)" })).toBeVisible();
});

test("rnf04: si el servidor deja de responder se avisa, no se pierde la pantalla y al volver se quita el aviso", async ({ page, expected }) => {
  expected.errors.push(/Failed to load resource/);
  await enter(page, "/personas");
  const people = page.getByRole("group", { name: "Personas en Vaciado, segundo lote de OPP-0207" });
  await expect(people.locator("output")).toHaveText("2");
  await page.route("**/api/**", (route) => route.abort());
  await people.getByRole("button", { name: /^Añadir/ }).click();
  await expect(toast(page)).toContainText("No hay conexión con el servidor.");
  await expect(people.locator("output")).toHaveText("2");
  await expect(page.getByText(/Lo que ves puede no estar al día/)).toBeVisible({ timeout: 10_000 });
  await page.unroute("**/api/**");
  await page.getByRole("button", { name: "Reintentar ahora" }).click();
  await expect(page.getByText(/Lo que ves puede no estar al día/)).toHaveCount(0);
});

test("si la sesión termina a mitad del trabajo, se vuelve a entrar en la misma pantalla", async ({ page, context, expected }) => {
  expected.errors.push(/401/);
  await enter(page, "/programa?pedido=PV-0412");
  await expect(page.locator("#f-order")).toHaveValue("PV-0412");
  await context.clearCookies();
  await expect(page).toHaveURL(/\/acceso\?volver=/, { timeout: 10_000 });
  await page.getByRole("button", { name: "Entrar como Supervisión" }).click();
  await expect(page.locator("#f-order")).toHaveValue("PV-0412");
});

test("una página que no existe lo dice y ofrece volver", async ({ page }) => {
  await enter(page);
  await page.goto("/nada");
  await page.getByRole("link", { name: "Ir al inicio" }).click();
  await expect(page.getByRole("heading", { level: 1 })).toContainText("Supervisión");
});

for (const width of [360, 390, 768, 1024, 1440]) {
  test(`a ${width} px ninguna pantalla se desborda`, async ({ page }) => {
    await page.setViewportSize({ width, height: 800 });
    const check = async (path: string) => expect(await page.evaluate(() => document.documentElement.scrollWidth - document.documentElement.clientWidth), path).toBe(0);
    await page.goto("/acceso");
    await check("/acceso");
    const board = page.locator(".gantry-board");
    expect(await board.evaluate((el) => el.scrollWidth - el.clientWidth)).toBe(0);
    await enter(page);
    for (const path of SCREENS) {
      await page.goto(path);
      await expect(page.getByRole("heading", { level: 1 })).toBeVisible();
      await check(path);
    }
  });
}

test("en el teléfono, la barra inferior cambia de pantalla y los filtros se abren al pedirlos", async ({ page }) => {
  await page.setViewportSize({ width: 390, height: 844 });
  await enter(page);
  const bar = page.getByRole("navigation", { name: "Pantallas de uso diario" });
  await expect(bar.getByRole("link")).toHaveCount(5);
  await bar.getByRole("link", { name: "Programa" }).click();
  await expect(page).toHaveURL(/\/programa$/);
  await expect(bar.locator("[aria-current=page]")).toHaveText("Programa");
  await expect(page.locator("#f-order")).toBeHidden();
  await page.getByRole("button", { name: "Filtros" }).click();
  await page.locator("#f-order").selectOption("PV-0412");
  await expect(page.getByRole("button", { name: "Filtros (1)" })).toBeVisible();
  /* Lo último de la página no queda debajo de la barra. */
  await page.evaluate(() => window.scrollTo(0, document.documentElement.scrollHeight));
  const last = await page.locator(".week").boundingBox();
  expect(last!.y + last!.height).toBeLessThan((await bar.boundingBox())!.y);
});

test("lo que recibe el foco en el pedido no queda debajo de la barra de guardar", async ({ page }) => {
  await page.setViewportSize({ width: 1280, height: 720 });
  await enter(page, "/pedidos");
  await page.getByLabel("Pedido de venta").focus();
  for (let i = 0; i < 14; i++) {
    await page.keyboard.press("Tab");
    const hidden = await page.evaluate(() => {
      const bar = document.querySelector(".confirm-bar")!;
      const el = document.activeElement!;
      return !bar.contains(el) && el.tagName === "INPUT" && el.getBoundingClientRect().bottom > bar.getBoundingClientRect().top;
    });
    expect(hidden).toBe(false);
  }
});

for (const width of [320, 390]) {
  test(`el aviso de datos de ejemplo se ve en un teléfono de ${width} px`, async ({ page }) => {
    await page.setViewportSize({ width, height: 844 });
    await enter(page);
    await expect(page.locator(".topbar").getByText("Datos de ejemplo")).toBeInViewport({ ratio: 1 });
    expect(await page.evaluate(() => document.documentElement.scrollWidth)).toBeLessThanOrEqual(width);
    await page.locator(".topbar").screenshot({ path: `test-results/aviso-${width}.png` });
  });
}

test("en una tablet acostada la semana se ve entera, con el menú angosto", async ({ page }) => {
  await page.setViewportSize({ width: 1024, height: 768 });
  await enter(page, "/programa");
  await expect(page.locator(".day-tabs")).toBeHidden();
  await expect(page.locator(".week thead th:visible")).toHaveCount(7);
  await expect(page.getByRole("navigation", { name: "Principal" }).getByRole("link", { name: "Reprogramar" })).toBeVisible();
});

for (const width of [360, 1440]) {
  test(`accesibilidad automática (WCAG 2.2 AA) a ${width} px`, async ({ page }) => {
    test.setTimeout(90_000);
    await page.setViewportSize({ width, height: 900 });
    const check = async (path: string) => {
      await page.evaluate(axe);
      const found = await page.evaluate(async () => {
        const run = (window as unknown as { axe: { run: (o: object) => Promise<{ violations: { id: string; nodes: { html: string }[] }[] }> } }).axe.run;
        const { violations } = await run({ runOnly: ["wcag2a", "wcag2aa", "wcag21a", "wcag21aa", "wcag22aa", "best-practice"] });
        return violations.map((v) => `${v.id}: ${v.nodes[0].html.slice(0, 160)}`);
      });
      expect(found, path).toEqual([]);
    };
    await page.goto("/acceso");
    await check("/acceso");
    await enter(page);
    for (const path of SCREENS) {
      await page.goto(path);
      await expect(page.getByRole("heading", { level: 1 })).toBeVisible();
      await check(path);
    }
    await page.goto("/");
    await page.getByRole("button", { name: /OPP-0205/ }).first().click();
    await check("ficha");
  });
}
