"use server";

import { cookies, headers } from "next/headers";
import { redirect } from "next/navigation";

import { readError, type ApiSession } from "@/lib/api";
import { safeReturn } from "@/lib/portal";
import { apiUrl, COOKIE } from "@/lib/session";

export type SignInState = { error?: string; user?: string };

/** La contraseña y el freno a los intentos los comprueba la API. */
export async function signIn(_: SignInState, form: FormData): Promise<SignInState> {
  const user = String(form.get("user") ?? "").trim().toLowerCase().slice(0, 80);
  const password = String(form.get("password") ?? "").slice(0, 200);
  if (!user || !password) return { user, error: "Escribe tu usuario y tu contraseña." };

  /* La última dirección la pone nuestro proxy; las demás puede inventarlas quien llama. */
  const address = (await headers()).get("x-forwarded-for")?.split(",").at(-1)?.trim() ?? "";
  let response: Response;
  try {
    response = await fetch(`${apiUrl(process.env)}/session`, {
      method: "POST", cache: "no-store",
      headers: { "content-type": "application/json", "x-forwarded-for": address },
      body: JSON.stringify({ user, password }),
    });
  } catch {
    return { user, error: "El servidor no responde. Prueba en un momento o avisa a quien lo administra." };
  }
  if (!response.ok) return { user, error: (await readError(response)).message };

  const session = (await response.json()) as ApiSession;
  (await cookies()).set(COOKIE, session.token, {
    httpOnly: true, sameSite: "lax", secure: process.env.NODE_ENV === "production", path: "/", maxAge: session.seconds,
  });
  redirect(safeReturn(form.get("volver")));
}

export async function signOut(): Promise<void> {
  const jar = await cookies();
  const token = jar.get(COOKIE)?.value;
  /* Aunque la API no responda, este navegador deja de tener la sesión. */
  if (token) await fetch(`${apiUrl(process.env)}/session`, { method: "DELETE", headers: { cookie: `${COOKIE}=${encodeURIComponent(token)}` } }).catch(() => null);
  jar.delete(COOKIE);
  redirect("/acceso");
}
