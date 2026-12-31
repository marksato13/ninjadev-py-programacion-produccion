import { enter, expect, test } from "./base";

test("sin sesión, cada pantalla lleva al acceso y al entrar se vuelve a ella", async ({ page }) => {
  for (const path of ["/sistema", "/sistema/pedidos", "/sistema/programa", "/sistema/personas", "/sistema/hoja", "/sistema/avance"]) {
    await page.goto(path);
    await expect(page).toHaveURL(/\/acceso/);
  }
  await enter(page, "/sistema/reprogramar?opp=OPP-0206");
  await expect(page.getByLabel("O.P.P.", { exact: true })).toHaveValue("OPP-0206");
});

test("un enlace preparado no saca de la web al entrar", async ({ page }) => {
  await page.goto("/acceso?volver=//example.com/");
  await page.getByRole("button", { name: "Entrar como Supervisión" }).click();
  await expect(page.getByRole("heading", { level: 1 })).toContainText("Supervisión");
  expect(new URL(page.url()).hostname).toBe("localhost");
});

test("una sesión falsificada no entra", async ({ page, context, baseURL }) => {
  await context.addCookies([{ name: "sesion", value: "eyJ1c2VyIjoic3VwZXJ2aXNpb24ifQ.falsa", url: baseURL! }]);
  await page.goto("/sistema/avance");
  await expect(page).toHaveURL(/\/acceso/);
});

test("rnf03: sin sesión la API tampoco responde a través de la web", async ({ request }) => {
  for (const path of ["/api/plan", "/api/plan/version", "/api/session"]) expect((await request.get(path)).status(), path).toBe(401);
  expect((await request.post("/api/demo/reset")).status()).toBe(401);
});

test("usuario y contraseña: error, freno tras cinco fallos y entrada con teclado", async ({ page }) => {
  await page.goto("/acceso");
  const user = page.getByLabel("Usuario");
  const password = page.getByLabel("Contraseña", { exact: true });
  await user.fill("nadie");
  for (let i = 0; i < 5; i++) {
    await password.fill(`mala${i}`);
    await password.press("Enter");
    await expect(password).toHaveValue("");
    await expect(page.getByText("El usuario o la contraseña no coinciden.")).toBeVisible();
  }
  await expect(user).toHaveValue("nadie");
  await expect(password).toBeFocused();
  await password.fill("mala");
  await password.press("Enter");
  await expect(page.getByText(/Demasiados intentos/)).toBeVisible();

  await user.fill("Planificacion");
  await password.fill("demo");
  await page.getByRole("button", { name: "Mostrar la contraseña" }).click();
  await expect(password).toHaveAttribute("type", "text");
  await password.press("Enter");
  await expect(page.getByRole("heading", { level: 1 })).toContainText("Planificación");
});

test("cerrar sesión corta el acceso", async ({ page }) => {
  await enter(page);
  await page.getByRole("button", { name: "Supervisión" }).click();
  await page.getByRole("button", { name: "Cerrar sesión" }).click();
  await expect(page).toHaveURL(/\/acceso/);
  await page.goto("/sistema/avance");
  await expect(page).toHaveURL(/\/acceso\?volver=/);
});
