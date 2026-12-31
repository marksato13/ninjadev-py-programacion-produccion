import { expect, test as base, type Page } from "@playwright/test";

import { apiPort, webPort } from "../playwright.config.ts";

/** La API de este proceso, sin pasar por la web: para preparar datos o hacer de otra persona. */
export type Api = (method: string, path: string, body?: unknown) => Promise<Response>;

/** Cualquier error de la consola o de la página hace fallar la prueba. */
export const test = base.extend<{ clean: void; expected: { errors: RegExp[] } }, { api: Api; state: { version: number } }>({
  baseURL: async ({}, provide, info) => provide(`http://localhost:${webPort(info.parallelIndex)}`),
  api: [async ({}, provide, info) => {
    const root = `http://127.0.0.1:${apiPort(info.parallelIndex)}`;
    const json = { "content-type": "application/json" };
    const session = await fetch(`${root}/session`, { method: "POST", headers: json, body: JSON.stringify({ user: "supervision", password: "demo" }) });
    const { token } = (await session.json()) as { token: string };
    await provide((method, path, body) => fetch(root + path, {
      method, headers: { cookie: `sesion=${token}`, ...(body !== undefined && json) }, body: body === undefined ? undefined : JSON.stringify(body),
    }));
  }, { scope: "worker" }],
  state: [async ({}, provide) => provide({ version: -1 }), { scope: "worker" }],
  /** Errores que la prueba provoca a propósito. */
  expected: async ({}, provide) => provide({ errors: [] }),
  clean: [async ({ page, api, state, expected }, use) => {
    /* Cada prueba empieza con el ejemplo intacto; solo se rehace si la anterior guardó algo. */
    const version = async () => ((await (await api("GET", "/plan/version")).json()) as { pulse: number }).pulse;
    if ((await version()) !== state.version) {
      expect((await api("POST", "/demo/reset")).status).toBe(200);
      state.version = await version();
    }
    const problems: string[] = [];
    page.on("pageerror", (error) => problems.push(error.message));
    page.on("console", (message) => { if (message.type() === "error" && !message.text().includes("404")) problems.push(message.text()); });
    await use();
    expect(problems.filter((text) => !expected.errors.some((known) => known.test(text)))).toEqual([]);
  }, { auto: true }],
});
export { expect };

export async function enter(page: Page, path = "/sistema", role = "Supervisión") {
  await page.goto(path);
  if (!["Supervisión", "Planificación"].includes(role)) await page.getByText("Entrar con otro cargo").click();
  await page.getByRole("button", { name: `Entrar como ${role}` }).click();
  await page.waitForURL((url) => url.pathname + url.search === path);
}

export const toast = (page: Page) => page.locator(".toast");
export const undo = (page: Page) => toast(page).getByRole("button", { name: "Deshacer" }).click();
