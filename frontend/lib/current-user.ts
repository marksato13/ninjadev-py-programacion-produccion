import { cookies } from "next/headers";
import { redirect } from "next/navigation";

import { COOKIE, readToken, type User } from "./session.ts";

/** Las rutas de datos de la futura API deben llamar a esto también: el diseño común no basta para protegerlas. */
export async function requireUser(): Promise<User> {
  const user = readToken(process.env, (await cookies()).get(COOKIE)?.value);
  if (!user) redirect("/acceso");
  return user;
}
