import { defineConfig } from "@playwright/test";

const PORT = 3110;

/** Se prueba la web construida, no la de desarrollo: antes hace falta `npm run build`. */
export default defineConfig({
  testDir: "e2e",
  fullyParallel: true,
  forbidOnly: Boolean(process.env.CI),
  retries: 0,
  workers: process.env.CI ? 2 : 4,
  reporter: "list",
  use: { baseURL: `http://localhost:${PORT}`, channel: "chrome", locale: "es-PE", viewport: { width: 1440, height: 900 }, screenshot: "only-on-failure" },
  webServer: {
    command: `npm run start -- -p ${PORT}`,
    url: `http://localhost:${PORT}/acceso`,
    env: { DEMO_ACCESS: "1", APP_USERS: "", SESSION_SECRET: "" },
    reuseExistingServer: false,
  },
});
