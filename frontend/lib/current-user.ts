import { cookies } from "next/headers";
import { redirect } from "next/navigation";

import { apiUrl, COOKIE, type User } from "./session.ts";

/** Quién tiene la sesión abierta, según el servidor; `null` si nadie. Falla si la API no responde. */
export async function currentUser(): Promise<User | null> {
  const token = (await cookies()).get(COOKIE)?.value;
  if (!token) return null;
  const response = await fetch(`${apiUrl(process.env)}/session`, { headers: { cookie: `${COOKIE}=${encodeURIComponent(token)}` }, cache: "no-store" });
  if (response.status === 401) return null;
  if (!response.ok) throw new Error(`La API respondió ${response.status} al comprobar la sesión`);
  return (await response.json()) as User;
}

export async function requireUser(): Promise<User> {
  const user = await currentUser();
  if (!user) redirect("/acceso");
  return user;
}
