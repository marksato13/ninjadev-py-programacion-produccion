import { enter, expect, test, toast, undo } from "./base";
import { excelRows } from "./excel";

test("rn07: corregir un pedido desde su ficha queda guardado y se puede deshacer", async ({ page }) => {
  await enter(page, "/sistema/programa?pedido=PV-0409");
  await page.getByRole("button", { name: "Por pedido" }).click();
  await page.getByRole("button", { name: "OPP-0202" }).click();
  await page.getByRole("button", { name: "Corregir PV-0409" }).click();
  const dialog = page.getByRole("dialog", { name: "Corregir PV-0409" });
  const save = dialog.getByRole("button", { name: "Guardar cambios" });
  await expect(save).toBeDisabled();
  await dialog.getByLabel("Cliente").fill("Cliente inventado");
  await dialog.getByLabel("Fecha comercial de OPP-0202").fill("2026-11-20");
  await save.click();
  await expect(dialog.getByText("Esa fecha ya pasó.")).toBeVisible();
  await expect(dialog.getByLabel("Fecha comercial de OPP-0202")).toBeFocused();
  await dialog.getByLabel("Fecha comercial de OPP-0202").fill("2026-12-02");
  await expect(dialog.getByText(/OPP-0202 termina el jue 3 dic, después/)).toBeVisible();
  await save.click();
  await expect(toast(page)).toContainText("PV-0409 corregido.");
  await expect(dialog).toHaveCount(0);

  await page.reload();
  await page.getByRole("button", { name: "Por pedido" }).click();
  await page.getByRole("button", { name: "OPP-0202" }).click();
  const panel = page.getByRole("dialog", { name: "OPP-0202" });
  await expect(panel).toContainText("Cliente inventado");
  await expect(panel.locator(".facts")).toContainText("mié 2 dic");
  await expect(panel.getByText("No llega a su fecha")).toBeVisible();
  await panel.getByRole("button", { name: "Corregir PV-0409" }).click();
  await dialog.getByLabel("Cliente").fill("Otro inventado");
  await save.click();
  await undo(page);
  await expect(toast(page)).toHaveCount(0);
  await page.goto("/sistema/ajustes");
  await expect(page.getByRole("row").nth(1)).toContainText("Se deshizo: PV-0409 corregido: cliente.");
});

test("rn11: planificación corrige un pedido, pero la prioridad no", async ({ page }) => {
  await enter(page, "/sistema/programa", "Planificación");
  await page.getByRole("button", { name: "Por pedido" }).click();
  await page.getByRole("button", { name: "OPP-0202" }).click();
  await page.getByRole("button", { name: "Corregir PV-0409" }).click();
  await expect(page.getByLabel("Prioridad", { exact: true })).toBeDisabled();
  await page.keyboard.press("Escape");
  await page.goto("/sistema/ajustes?vista=cuentas");
  await expect(page.getByRole("button", { name: "Registro de cambios" })).toHaveAttribute("aria-pressed", "true");
  await expect(page.getByRole("button", { name: "Cuentas" })).toHaveCount(0);
  await page.getByRole("button", { name: "Feriados" }).click();
  await expect(page.getByText("Los feriados los pone supervisión.")).toBeVisible();
});

test("rn09: un feriado con trabajo avisa, bloquea el día y se puede quitar", async ({ page }) => {
  await enter(page, "/sistema/ajustes?vista=feriados");
  await expect(page.getByText(/No hay feriados/)).toBeVisible();
  await page.getByRole("button", { name: "Añadir feriado" }).click();
  await expect(page.getByText("Elige un día desde mañana.")).toBeVisible();
  await page.getByLabel("Día sin trabajo").fill("2026-12-08");
  await page.getByLabel("Nombre del feriado").fill("Feriado inventado");
  await page.getByRole("button", { name: "Añadir feriado" }).click();
  await expect(toast(page)).toContainText("El mar 8 dic no se trabaja.");
  await expect(page.getByRole("link", { name: /^Reprogramar \d+ actividades$/ })).toBeVisible();

  await page.goto("/sistema/programa");
  await page.getByRole("button", { name: "Semana siguiente" }).click();
  await expect(page.getByRole("columnheader", { name: /mar 8 dic/i })).toContainText("Sin turno");
  await expect(page.getByRole("heading", { name: "Pintura no alcanza el mar 8 dic" })).toBeVisible();

  await page.goto("/sistema/ajustes?vista=feriados");
  await page.getByRole("button", { name: "Quitar el mar 8 dic" }).click();
  await expect(page.getByText(/No hay feriados/)).toBeVisible();
});

test("rf15: el catálogo busca, corrige con código y no admite repetidos", async ({ page, expected }) => {
  expected.errors.push(/409/);
  await enter(page, "/sistema/ajustes?vista=catalogo", "Planificación");
  await page.getByLabel("Buscar por nombre o código").fill("embalaje");
  await page.getByRole("button", { name: "Corregir Embalaje, Generales" }).click();
  await page.getByLabel("Código (opcional)").fill("GEN-01");
  await page.getByRole("button", { name: "Guardar cambios" }).click();
  await expect(page.getByRole("dialog")).toHaveCount(0);
  await page.reload();
  await page.getByLabel("Buscar por nombre o código").fill("gen-01");
  await expect(page.getByRole("row", { name: /Embalaje GEN-01 Generales/ })).toBeVisible();

  await page.getByRole("button", { name: "Añadir actividad" }).click();
  await page.getByLabel("Nombre", { exact: true }).fill("Otra inventada");
  await page.getByLabel("Código (opcional)").fill("gen-01");
  await page.getByRole("button", { name: "Añadir al catálogo" }).click();
  await expect(toast(page)).toContainText("ya es de «Embalaje»");
  await expect(page.getByLabel("Nombre", { exact: true })).toHaveValue("Otra inventada");
});

test("rnf03: crear una cuenta, entrar con ella, cambiar su contraseña y darla de baja", async ({ page, browser, baseURL, expected }) => {
  expected.errors.push(/4\d\d/);
  const user = `prueba.${Date.now()}`;
  await enter(page, "/sistema/ajustes?vista=cuentas");
  await page.getByRole("button", { name: "Crear cuenta" }).click();
  await page.getByLabel("Usuario").fill(user);
  await page.getByLabel("Nombre").fill("Turno inventado");
  await page.getByLabel("Contraseña").fill("corta");
  await page.getByRole("button", { name: "Crear la cuenta" }).click();
  await expect(page.getByText("Usa 12 caracteres o más.")).toBeVisible();
  await page.getByLabel("Contraseña").fill("clave-inventada-1");
  await page.getByRole("button", { name: "Crear la cuenta" }).click();
  await expect(page.getByRole("row", { name: new RegExp(user) })).toContainText("Activa");

  const other = await (await browser.newContext({ baseURL })).newPage();
  const signIn = async (password: string) => {
    await other.goto("/acceso");
    await other.locator("input[autocomplete=username]").fill(user);
    await other.locator("input[autocomplete=current-password]").fill(password);
    await other.locator("input[autocomplete=current-password]").press("Enter");
  };
  await signIn("clave-inventada-1");
  await other.getByRole("button", { name: "Turno inventado" }).click();
  await other.getByRole("button", { name: "Cambiar mi contraseña" }).click();
  await other.getByLabel("Contraseña actual").fill("no-es-esta-clave");
  await other.getByLabel("Contraseña nueva").fill("clave-inventada-2");
  await other.getByLabel("Repite la nueva").fill("clave-inventada-2");
  await other.getByRole("button", { name: "Cambiar la contraseña" }).click();
  await expect(toast(other)).toContainText("La contraseña actual no es esa.");
  await other.getByLabel("Contraseña actual").fill("clave-inventada-1");
  await other.getByRole("button", { name: "Cambiar la contraseña" }).click();
  await expect(toast(other)).toContainText("Contraseña cambiada.");

  await page.getByRole("button", { name: `Editar ${user}` }).click();
  await page.getByLabel("Puede entrar al sistema").uncheck();
  await page.getByRole("button", { name: "Guardar cuenta" }).click();
  await expect(page.getByRole("row", { name: new RegExp(user) })).toContainText("De baja");
  await expect(other).toHaveURL(/\/acceso/, { timeout: 10_000 });
  await signIn("clave-inventada-2");
  await expect(other.getByText("El usuario o la contraseña no coinciden.")).toBeVisible();
  await other.context().close();
});

test("rnf03: el registro se filtra, recibe lo de otra persona y carga lo antiguo", async ({ page, api }) => {
  for (let i = 1; i <= 52; i++) await api("PUT", "/areas/pin/days/2026-12-03/overtime", { minutes: i });
  await enter(page, "/sistema/ajustes");
  const rows = page.locator("tbody tr");
  await expect(rows).toHaveCount(50);
  await page.getByRole("button", { name: "Ver cambios más antiguos" }).click();
  await expect(rows).toHaveCount(53);
  await expect(page.getByRole("button", { name: "Ver cambios más antiguos" })).toHaveCount(0);
  await api("POST", "/areas/pin/staff", { people: 3, valid_from: "2026-12-03" });
  await expect(rows.first()).toContainText("Plantilla", { timeout: 10_000 });
  await expect(rows).toHaveCount(54);
  await page.getByLabel("Tipo de cambio").selectOption("Plantilla");
  await expect(rows).toHaveCount(1);
});

test("rf20: la semana se descarga con lo planificado y lo real", async ({ page }) => {
  await enter(page, "/sistema/programa");
  const [file] = await Promise.all([page.waitForEvent("download"), page.getByRole("button", { name: "Descargar Excel" }).click()]);
  expect(file.suggestedFilename()).toBe("programa-2026-11-30.xlsx");
  const rows = excelRows((await file.path())!);
  expect(rows[3].slice(9, 12)).toEqual(["Minutos previstos", "Avance", "Minutos reales"]);
  expect(rows).toHaveLength(4 + (await page.locator(".page-head p").innerText()).match(/^(\d+)/)!.map(Number)[0]);
  expect(rows.find((r) => r[3] === "OPP-0208" && r[5] === "Corte y soldadura de base")![10]).toBe("0.75");
});
