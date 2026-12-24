import { existsSync, readFileSync } from "node:fs";
import { join } from "node:path";
import { cache } from "react";

export type Brand = { name: string; light: string; dark: string };

/**
 * Logotipo de la empresa, solo si alguien lo puso en `public/marca/` de esta máquina.
 * Esa carpeta no entra en Git mientras no haya permiso escrito (#56). Sin ella se ve el nombre del sistema.
 */
export const getBrand = cache((): Brand | null => {
  const folder = join(process.cwd(), "public", "marca");
  const has = (file: string) => existsSync(join(folder, file));
  if (!has("logo-color.png") || !has("logo-blanco.png")) return null;
  const name = has("nombre.txt") ? readFileSync(join(folder, "nombre.txt"), "utf8").trim() : "";
  return { name: name || "Logotipo de la empresa", light: "/marca/logo-color.png", dark: "/marca/logo-blanco.png" };
});
