import { existsSync } from "node:fs";

import { defineConfig } from "@playwright/test";

/** Cada proceso prueba contra su propia web, su propia API y su propia base: nadie pisa los datos de otro. */
/* `E2E_WORKERS=1` sirve cuando al equipo le queda poca memoria. */
const WORKERS = Number(process.env.E2E_WORKERS) || (process.env.CI ? 2 : 3);
export const webPort = (worker: number) => 3110 + worker;
export const apiPort = (worker: number) => 8130 + worker;

const local = process.platform === "win32" ? ".venv/Scripts/python.exe" : ".venv/bin/python";
const python = process.env.PYTHON ?? (existsSync(new URL(`../backend/${local}`, import.meta.url)) ? local : "python");

/** Se prueba la web construida, no la de desarrollo: antes hace falta `npm run build`. */
export default defineConfig({
  testDir: "e2e",
  fullyParallel: true,
  forbidOnly: Boolean(process.env.CI),
  retries: 0,
  workers: WORKERS,
  reporter: "list",
  use: { channel: "chrome", locale: "es-PE", viewport: { width: 1440, height: 900 }, screenshot: "only-on-failure" },
  webServer: Array.from({ length: WORKERS }, (_, i) => [
    {
      command: `"${python}" ../frontend/e2e/stack.py ${i} ${apiPort(i)}`,
      cwd: "../backend", url: `http://127.0.0.1:${apiPort(i)}/health`, reuseExistingServer: false,
    },
    {
      command: `npm run start -- -p ${webPort(i)}`,
      url: `http://localhost:${webPort(i)}/acceso`, reuseExistingServer: false,
      env: { DEMO_ACCESS: "1", API_URL: `http://127.0.0.1:${apiPort(i)}` },
    },
  ]).flat(),
});
