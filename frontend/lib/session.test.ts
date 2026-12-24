import assert from "node:assert/strict";
import { test } from "node:test";

import { checkPassword, createLimiter, createToken, hashPassword, isConfigured, isDemo, readToken, SESSION_SECONDS } from "./session.ts";

const env = {
  NODE_ENV: "production",
  SESSION_SECRET: "x".repeat(32),
  APP_USERS: JSON.stringify([{ user: "ana", name: "Ana", role: "Supervisión", hash: hashPassword("clave larga") }]),
};

test("sesión: la contraseña correcta entra y la incorrecta no", () => {
  assert.equal(checkPassword(env, "ana", "clave larga")?.name, "Ana");
  assert.equal(checkPassword(env, "ana", "otra"), null);
  assert.equal(checkPassword(env, "nadie", "clave larga"), null);
  assert.equal("hash" in checkPassword(env, "ana", "clave larga")!, false);
});

test("sesión: una cookie manipulada, ajena o vencida no vale", () => {
  const now = Date.now();
  const token = createToken(env, "ana", now);
  assert.equal(readToken(env, token, now)?.user, "ana");
  const [body, signature] = token.split(".");
  const forged = Buffer.from(JSON.stringify({ user: "ana", exp: now * 2 })).toString("base64url");
  for (const bad of [undefined, "", "a", "a.b", `${forged}.${signature}`, `${body}.`, `${token}.x`]) assert.equal(readToken(env, bad, now), null);
  assert.equal(readToken({ ...env, SESSION_SECRET: "y".repeat(32) }, token, now), null);
  assert.equal(readToken(env, token, now + SESSION_SECONDS * 1000), null);
});

test("sesión: quitar a alguien de la lista le cierra el acceso", () => {
  const token = createToken(env, "ana");
  const others = JSON.stringify([{ user: "luz", name: "Luz", role: "x", hash: hashPassword("z") }]);
  assert.equal(readToken({ ...env, APP_USERS: others }, token), null);
});

test("sesión: en producción no hay cuentas de demostración salvo que se pidan", () => {
  const production = { NODE_ENV: "production" };
  assert.equal(isDemo(production), false);
  assert.equal(isConfigured(production), false);
  assert.equal(checkPassword(production, "supervision", "demo"), null);
  assert.throws(() => createToken(production, "supervision"));
  assert.equal(isConfigured({ ...env, SESSION_SECRET: "corto" }), false);
  assert.equal(checkPassword({ NODE_ENV: "development" }, "supervision", "demo")?.role, "Supervisión");
});

test("sesión: cinco fallos seguidos obligan a esperar", () => {
  const limiter = createLimiter(5, 30_000, 2);
  for (let i = 0; i < 4; i++) limiter.fail("ana", 0);
  assert.equal(limiter.waitFor("ana", 0), 0);
  limiter.fail("ana", 0);
  assert.equal(limiter.waitFor("ana", 0), 30);
  assert.equal(limiter.waitFor("ana", 30_000), 0);
  limiter.clear("ana");
  assert.equal(limiter.waitFor("ana", 0), 0);
});

test("sesión: el freno se reinicia al terminar la espera", () => {
  const limiter = createLimiter(5, 30_000);
  for (let i = 0; i < 5; i++) limiter.fail("ana", 0);
  limiter.fail("ana", 30_000);
  assert.equal(limiter.waitFor("ana", 30_000), 0);
});

test("sesión: un usuario guardado con mayúsculas también entra", () => {
  const upper = { ...env, APP_USERS: env.APP_USERS.replace('"ana"', '"Ana"') };
  assert.equal(checkPassword(upper, "ana", "clave larga")?.user, "ana");
});

test("una lista de usuarios mal escrita deja el acceso sin configurar y no lanza", () => {
  for (const bad of ["{", "{}", "[{}]", "[null]"]) {
    const env = { NODE_ENV: "production", SESSION_SECRET: "x".repeat(32), APP_USERS: bad };
    assert.equal(isConfigured(env), false);
    assert.equal(checkPassword(env, "ana", "clave"), null);
  }
});
