import { expect, test as base, type Page } from "@playwright/test";

/** Cualquier error de la consola o de la página hace fallar la prueba. */
export const test = base.extend<{ clean: void }>({
  clean: [async ({ page }, use) => {
    const problems: string[] = [];
    page.on("pageerror", (error) => problems.push(error.message));
    page.on("console", (message) => { if (message.type() === "error" && !message.text().includes("404")) problems.push(message.text()); });
    await use();
    expect(problems).toEqual([]);
  }, { auto: true }],
});
export { expect };

export async function enter(page: Page, path = "/", role: "Supervisión" | "Planificación" = "Supervisión") {
  await page.goto(path);
  await page.getByRole("button", { name: `Entrar como ${role}` }).click();
  await page.waitForURL((url) => url.pathname + url.search === path);
}

export const toast = (page: Page) => page.locator(".toast");
export const undo = (page: Page) => toast(page).getByRole("button", { name: "Deshacer" }).click();
