import { createHmac, randomBytes, scryptSync, timingSafeEqual } from "node:crypto";

export type User = { user: string; name: string; role: string };
type Account = User & { hash: string };
type Env = Record<string, string | undefined>;

export const COOKIE = "sesion";
export const SESSION_SECONDS = 8 * 60 * 60;
/** Solo para las cuentas de demostración, que nunca se activan solas en producción. */
export const DEMO_PASSWORD = "demo";

const shared = globalThis as typeof globalThis & { demoSecret?: string; demoAccounts?: Account[] };

export function hashPassword(password: string, salt = randomBytes(16).toString("hex")): string {
  return `${salt}:${scryptSync(password, salt, 32).toString("hex")}`;
}

const DUMMY = hashPassword(randomBytes(16).toString("hex"));

export const isDemo = (env: Env) => !env.APP_USERS && (env.NODE_ENV !== "production" || env.DEMO_ACCESS === "1");

function accounts(env: Env): Account[] {
  if (env.APP_USERS) {
    /* Una lista mal escrita deja el acceso sin configurar, con su aviso, en vez de tumbar la web. */
    try {
      return (JSON.parse(env.APP_USERS) as Account[]).map((a) => ({ ...a, user: a.user.toLowerCase() }));
    } catch {
      return [];
    }
  }
  if (!isDemo(env)) return [];
  shared.demoAccounts ??= [
    { user: "supervision", name: "Supervisión", role: "Supervisión", hash: hashPassword(DEMO_PASSWORD) },
    { user: "planificacion", name: "Planificación", role: "Planificación", hash: hashPassword(DEMO_PASSWORD) },
  ];
  return shared.demoAccounts;
}

function secret(env: Env): string | null {
  if (env.SESSION_SECRET && env.SESSION_SECRET.length >= 32) return env.SESSION_SECRET;
  if (!isDemo(env)) return null;
  return (shared.demoSecret ??= randomBytes(32).toString("hex"));
}

/** Falta configurar usuarios o el secreto: nadie puede entrar. */
export const isConfigured = (env: Env) => secret(env) !== null && accounts(env).length > 0;

export function checkPassword(env: Env, user: string, password: string): User | null {
  const account = accounts(env).find((a) => a.user === user);
  /* Se calcula siempre, exista o no la cuenta, para que el tiempo no delate qué usuarios existen. */
  const [salt, expected] = (account?.hash ?? DUMMY).split(":");
  const matches = timingSafeEqual(scryptSync(password, salt, 32), Buffer.from(expected, "hex"));
  return account && matches ? { user: account.user, name: account.name, role: account.role } : null;
}

const sign = (body: string, key: string) => createHmac("sha256", key).update(body).digest();

export function createToken(env: Env, user: string, now = Date.now()): string {
  const key = secret(env);
  if (!key) throw new Error("Falta SESSION_SECRET (32 caracteres o más).");
  const body = Buffer.from(JSON.stringify({ user, exp: now + SESSION_SECONDS * 1000 })).toString("base64url");
  return `${body}.${sign(body, key).toString("base64url")}`;
}

/** Quien ya no figura en la lista de usuarios pierde el acceso aunque su sesión no haya vencido. */
export function readToken(env: Env, token: string | undefined, now = Date.now()): User | null {
  const key = secret(env);
  const [body, signature, rest] = (token ?? "").split(".");
  if (!key || !body || !signature || rest !== undefined) return null;
  const given = Buffer.from(signature, "base64url");
  const expected = sign(body, key);
  if (given.length !== expected.length || !timingSafeEqual(given, expected)) return null;
  const { user, exp } = JSON.parse(Buffer.from(body, "base64url").toString()) as { user: string; exp: number };
  const account = exp > now ? accounts(env).find((a) => a.user === user) : undefined;
  return account ? { user: account.user, name: account.name, role: account.role } : null;
}

/** Freno a quien prueba contraseñas: tras cinco fallos seguidos, medio minuto de espera. */
export function createLimiter(max = 5, waitMs = 30_000, capacity = 1000) {
  const failures = new Map<string, { count: number; until: number }>();
  return {
    waitFor: (key: string, now = Date.now()) => Math.max(0, Math.ceil(((failures.get(key)?.until ?? 0) - now) / 1000)),
    fail(key: string, now = Date.now()) {
      const last = failures.get(key);
      const expired = last !== undefined && last.until > 0 && last.until <= now;
      const count = (expired ? 0 : last?.count ?? 0) + 1;
      failures.delete(key);
      if (failures.size >= capacity) failures.delete(failures.keys().next().value!);
      failures.set(key, { count, until: count >= max ? now + waitMs : 0 });
    },
    clear: (key: string) => failures.delete(key),
  };
}
