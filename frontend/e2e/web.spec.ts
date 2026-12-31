import { axeProblems, enter, expect, test, toast } from "./base";

const PAGES = ["/", "/nosotros", "/productos", "/productos?categoria=contencion", "/productos/guardavias-metalicos", "/servicios", "/blog", "/blog/que-dicen-los-colores", "/contacto"];

test("la web pública se ve sin sesión, en cualquier ancho y sin fallos de accesibilidad", async ({ page }) => {
  test.slow();
  for (const path of PAGES) {
    await page.goto(path);
    await expect(page.getByRole("heading", { level: 1 })).toBeVisible();
    await expect(page.getByText("Este sitio es una demostración con datos inventados")).toBeVisible();
    expect(await axeProblems(page), path).toEqual([]);
    for (const width of [360, 768, 1440]) {
      await page.setViewportSize({ width, height: 800 });
      expect(await page.evaluate(() => document.documentElement.scrollWidth - innerWidth), `${path} a ${width}`).toBeLessThanOrEqual(0);
    }
  }
});

test("del panel de la portada a un producto y de ahí a pedirlo: la solicitud llega a Ventas", async ({ page }) => {
  await page.goto("/");
  await page.getByRole("navigation", { name: "Categorías de productos" }).getByRole("link", { name: "Sistemas de contención" }).click();
  await expect(page.getByRole("heading", { level: 1 })).toHaveText("Sistemas de contención");
  await expect(page.getByRole("status")).toHaveText("4 productos");
  await page.getByRole("link", { name: /^Guardavías metálicos/ }).click();
  await page.getByRole("link", { name: "Cotizar este producto" }).click();
  await expect(page.getByLabel("Qué te interesa")).toHaveValue("Guardavías metálicos");

  await page.getByRole("button", { name: "Enviar solicitud" }).click();
  await expect(page.getByLabel("Nombre")).toBeFocused();
  await expect(page.getByText("Deja un correo o un teléfono")).toBeVisible();
  await page.getByLabel("Nombre").fill("Persona Inventada");
  await page.getByLabel("Teléfono").fill("000 000 000");
  await page.getByLabel("Qué necesitas").fill("40 metros con terminales.");
  await page.getByRole("button", { name: "Enviar solicitud" }).click();
  await expect(page.getByRole("heading", { name: "Recibimos tu solicitud" })).toBeVisible();

  await enter(page, "/sistema/solicitudes", "Ventas");
  const ticket = page.getByRole("listitem").filter({ hasText: "Persona Inventada" });
  await expect(ticket).toContainText("40 metros con terminales.");
  await ticket.getByRole("button", { name: "Atender a Persona Inventada" }).click();
  await expect(toast(page)).toContainText("está en atención");
  await expect(ticket).toContainText("En atención");
});

test("buscar un producto no exige tildes y dice cuando no hay nada", async ({ page }) => {
  await page.goto("/productos");
  await page.getByLabel("Buscar producto").fill("fotoluminiscentes evacuacion");
  await page.getByRole("button", { name: "Buscar" }).click();
  await expect(page.getByRole("status")).toContainText("0 productos");
  await page.getByLabel("Buscar producto").fill("SEÑALES mineria");
  await page.getByRole("button", { name: "Buscar" }).click();
  await expect(page.getByRole("link", { name: /^Señales para minería/ })).toBeVisible();
});

test("los faros enseñan la diferencia", async ({ page }) => {
  await page.goto("/");
  await page.getByRole("button", { name: "Apagar los faros" }).click();
  await expect(page.getByRole("button", { name: "Encender los faros" })).toHaveAttribute("aria-pressed", "false");
});

test("en el teléfono el menú se abre, navega y se cierra", async ({ page }) => {
  await page.setViewportSize({ width: 390, height: 844 });
  await page.goto("/");
  await page.getByRole("button", { name: "Menú" }).click();
  await page.getByRole("navigation", { name: "Menú" }).getByRole("link", { name: "Servicios" }).click();
  await expect(page).toHaveURL(/\/servicios$/);
  await expect(page.getByRole("navigation", { name: "Menú" })).toBeHidden();
});

test("administración publica un artículo y un producto, y se ven en la web", async ({ page }) => {
  await enter(page, "/sistema/web", "Administración");
  await page.getByRole("button", { name: "Añadir producto" }).click();
  const dialog = page.getByRole("dialog");
  await dialog.getByRole("button", { name: "Añadir producto" }).click();
  await expect(dialog.getByLabel("Nombre")).toBeFocused();
  await dialog.getByLabel("Nombre").fill("Señal de ensayo");
  await dialog.getByLabel("Categoría").selectOption({ label: "Señalización industrial" });
  await dialog.getByLabel("Resumen, una frase").fill("Para probar.");
  await dialog.getByLabel("Descripción").fill("Texto largo.");
  await dialog.getByRole("button", { name: "Añadir producto" }).click();
  await expect(toast(page)).toContainText("Señal de ensayo: guardado en la web.");
  await page.getByRole("button", { name: "Artículos" }).click();
  await page.getByRole("button", { name: "Escribir artículo" }).click();
  await dialog.getByLabel("Título").fill("Artículo de ensayo");
  await dialog.getByLabel("Resumen").fill("Corto.");
  await dialog.getByLabel("Texto").fill("Uno.\n\n## Dos\n\nTres.");
  await dialog.getByRole("button", { name: "Guardar artículo" }).click();
  await expect(page.getByRole("row", { name: /Artículo de ensayo/ })).toContainText("Borrador");

  await page.goto("/productos/senal-de-ensayo");
  await expect(page.getByRole("heading", { level: 1 })).toHaveText("Señal de ensayo");
  await page.goto("/blog/articulo-de-ensayo");
  await expect(page.getByRole("heading", { level: 1 })).toHaveText("Esta página no existe");
});
