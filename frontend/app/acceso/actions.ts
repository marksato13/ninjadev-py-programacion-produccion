"use server";

import { cookies, headers } from "next/headers";
import { redirect } from "next/navigation";

import { readError, type ApiSession } from "@/lib/api";
import { safeReturn } from "@/lib/portal";
import { apiUrl, COOKIE } from "@/lib/session";

export type SignInState = { error?: string; user?: string; /** La contraseña está bien y falta el código del teléfono. */ needsCode?: boolean };

/** La contraseña y el freno a los intentos los comprueba la API. */
export async function signIn(_: SignInState, form: FormData): Promise<SignInState> {
  const user = String(form.get("user") ?? "").trim().toLowerCase().slice(0, 80);
  const password = String(form.get("password") ?? "").slice(0, 200);
  const code = String(form.get("code") ?? "").slice(0, 40);
  if (!user || !password) return { user, error: "Escribe tu usuario y tu contraseña." };

  /* La última dirección la pone nuestro proxy; las demás puede inventarlas quien llama. */
  const address = (await headers()).get("x-forwarded-for")?.split(",").at(-1)?.trim() ?? "";
  let response: Response;
  try {
    response = await fetch(`${apiUrl(process.env)}/session`, {
      method: "POST", cache: "no-store",
      headers: { "content-type": "application/json", "x-forwarded-for": address },
      body: JSON.stringify({ user, password, code }),
    });
  } catch {
    return { user, error: "El servidor no responde. Prueba en un momento o avisa a quien lo administra." };
  }
  /* La primera vez que se pide el código no es un fallo: solo es el paso siguiente. */
  if (response.status === 428 && !code) return { user, needsCode: true };
  if (!response.ok) return { user, needsCode: response.status === 428 || (response.status === 429 && !!code), error: (await readError(response)).message };

  const session = (await response.json()) as ApiSession;
  (await cookies()).set(COOKIE, session.token, {
    httpOnly: true, sameSite: "lax", secure: process.env.NODE_ENV === "production", path: "/", maxAge: session.seconds,
  });
  redirect(safeReturn(form.get("volver")));
}

export type NewPasswordState = { error?: string; done?: boolean };

/** Con el enlace de un solo uso. La API comprueba que valga y que la contraseña sea bastante larga. */
export async function setNewPassword(_: NewPasswordState, form: FormData): Promise<NewPasswordState> {
  const next = String(form.get("new") ?? "").slice(0, 200);
  if (next !== String(form.get("again") ?? "").slice(0, 200)) return { error: "Las dos contraseñas no coinciden. Escríbelas otra vez." };
  let response: Response;
  try {
    response = await fetch(`${apiUrl(process.env)}/session/recovery`, {
      method: "POST", cache: "no-store", headers: { "content-type": "application/json" },
      body: JSON.stringify({ token: String(form.get("token") ?? "").slice(0, 200), new: next }),
    });
  } catch {
    return { error: "El servidor no responde. Tu enlace sigue sirviendo: prueba en un momento." };
  }
  return response.ok ? { done: true } : { error: (await readError(response)).message };
}

export async function signOut(): Promise<void> {
  const jar = await cookies();
  const token = jar.get(COOKIE)?.value;
  /* Aunque la API no responda, este navegador deja de tener la sesión. */
  if (token) await fetch(`${apiUrl(process.env)}/session`, { method: "DELETE", headers: { cookie: `${COOKIE}=${encodeURIComponent(token)}` } }).catch(() => null);
  jar.delete(COOKIE);
  redirect("/acceso");
}
