"use server";

import { cookies, headers } from "next/headers";
import { redirect } from "next/navigation";

import { safeReturn } from "@/lib/portal";
import { checkPassword, COOKIE, createLimiter, createToken, isConfigured, SESSION_SECONDS } from "@/lib/session";

const limiter = createLimiter();

export type SignInState = { error?: string; user?: string };

export async function signIn(_: SignInState, form: FormData): Promise<SignInState> {
  const user = String(form.get("user") ?? "").trim().toLowerCase().slice(0, 80);
  const password = String(form.get("password") ?? "").slice(0, 200);
  if (!isConfigured(process.env)) return { user, error: "El acceso no está configurado en este servidor. Avisa a quien lo administra." };
  if (!user || !password) return { user, error: "Escribe tu usuario y tu contraseña." };

  /* Por usuario y dirección: quien falla desde fuera no deja sin entrar a la persona real. La última dirección la pone nuestro proxy. */
  const address = (await headers()).get("x-forwarded-for")?.split(",").at(-1)?.trim() ?? "";
  const key = `${user}|${address}`;
  const wait = limiter.waitFor(key);
  if (wait > 0) return { user, error: `Demasiados intentos. Espera ${wait} segundos y vuelve a probar.` };

  const account = checkPassword(process.env, user, password);
  if (!account) {
    limiter.fail(key);
    return { user, error: "El usuario o la contraseña no coinciden." };
  }
  limiter.clear(key);
  (await cookies()).set(COOKIE, createToken(process.env, account.user), {
    httpOnly: true,
    sameSite: "lax",
    secure: process.env.NODE_ENV === "production",
    path: "/",
    maxAge: SESSION_SECONDS,
  });
  redirect(safeReturn(form.get("volver")));
}

export async function signOut(): Promise<void> {
  (await cookies()).delete(COOKIE);
  redirect("/acceso");
}
