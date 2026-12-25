import type { ApiUser } from "./api.ts";

export type User = { user: string; name: string; role: ApiUser["role"] };

export const COOKIE = "sesion";
export const ROLE_NAMES: Record<User["role"], string> = { supervision: "Supervisión", planificacion: "Planificación" };

/** El servidor exige lo mismo. */
export const MIN_PASSWORD = 12;

type Env = Record<string, string | undefined>;
/** Dirección interna de la API. El navegador nunca la ve: pide a `/api`. */
export const apiUrl = (env: Env) => env.API_URL || "http://127.0.0.1:8030";
/** Muestra las entradas de demostración. Solo funcionan si la base se creó con el ejemplo. */
export const isDemo = (env: Env) => env.NODE_ENV !== "production" || env.DEMO_ACCESS === "1";
