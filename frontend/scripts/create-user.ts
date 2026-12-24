import { createInterface } from "node:readline/promises";

import { hashPassword } from "../lib/session.ts";

const prompt = createInterface({ input: process.stdin, output: process.stdout });
const user = (await prompt.question("Usuario: ")).trim().toLowerCase();
const name = (await prompt.question("Nombre visible: ")).trim();
const role = (await prompt.question("Cargo: ")).trim();
const password = await prompt.question("Contraseña (12 caracteres o más): ");
prompt.close();

if (!user || !name || password.length < 12) {
  console.error("Falta el usuario o el nombre, o la contraseña es corta. No se generó nada.");
  process.exitCode = 1;
} else {
  console.log("\nAñade este objeto a la lista de APP_USERS:\n");
  console.log(JSON.stringify({ user, name, role, hash: hashPassword(password) }));
}
