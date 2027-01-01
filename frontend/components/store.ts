"use client";

import { useEffect, useRef, useState, useSyncExternalStore } from "react";

import { ApiError, request, toSnapshot, type ApiChange, type ApiPlan, type ApiVersion, type Snapshot } from "@/lib/api";
import { DAYS, NOW, setCalendar } from "@/lib/calendar";
import { setReference } from "@/lib/reference";
import type { Plan } from "@/lib/types";

/** Cada cuánto se pregunta si otra persona guardó algo (RNF-04). */
const POLL_MS = 5000;

function createStore<T>(initial: T) {
  let value = initial;
  const listeners = new Set<() => void>();
  return {
    get: () => value,
    set(next: T) {
      value = next;
      listeners.forEach((listener) => listener());
    },
    subscribe(listener: () => void) {
      listeners.add(listener);
      return () => void listeners.delete(listener);
    },
  };
}

/* ---------- Plan ---------- */

/** Lo que sabe cualquiera con sesión, aunque no pueda ver el programa. `pulse` sube con lo que guarde cualquier área. */
export type Status = { pulse: number; demo: boolean; day: string; clock: number };
const status = createStore<Status | null>(null);
const beat = (change: number) => {
  const now = status.get();
  if (now && change > now.pulse) status.set({ ...now, pulse: change });
};

type Shown = { version: number; demo: boolean; resettable: boolean; plan: Plan };
const shown = createStore<Shown | null>(null);
/** Vacío mientras hay conexión. */
const trouble = createStore("");
/** Lo último que confirmó el servidor: a esto se vuelve si un cambio falla. */
let confirmed: Snapshot | null = null;
let queue: Promise<unknown> = Promise.resolve();
let sending = 0;
/** Cuántos cambios se han mandado desde aquí. */
let sent = 0;
let seesPlan = false;

/** El calendario y las áreas se fijan antes de avisar, para que cada pantalla lea todo del mismo plan. */
function show(snapshot: Snapshot) {
  confirmed = snapshot;
  setCalendar(snapshot.calendar);
  setReference(snapshot.reference);
  shown.set({ version: snapshot.version, demo: snapshot.demo, resettable: snapshot.resettable, plan: snapshot.plan });
}

const signedOut = (error: unknown) => {
  if (!(error instanceof ApiError) || error.status !== 401) return false;
  /* Recarga completa a propósito: nada de la sesión anterior queda en memoria. */
  // eslint-disable-next-line @next/next/no-location-assign-relative-destination
  location.assign(`/acceso?volver=${encodeURIComponent(location.pathname + location.search)}`);
  return true;
};
const textOf = (error: unknown) => (error instanceof ApiError ? error.message : "Algo falló en esta pantalla.");
/** Se cortó sin respuesta clara: el servidor pudo guardarlo antes de caerse. */
const unsure = (error: unknown) => !(error instanceof ApiError) || error.unclear;

async function load() {
  const before = sent;
  const api = await request<ApiPlan>("GET", "/plan");
  /* Si mientras tanto se guardó algo aquí, esa respuesta es más nueva que esta. No se comparan versiones: al restaurar una copia, la buena es la menor. */
  if (sending === 0 && sent === before) show(toSnapshot(api));
}

export async function refresh() {
  if (sending) return;
  try {
    const planned = seesPlan && !confirmed ? load() : null;
    const { version, pulse, demo, now } = await request<ApiVersion>("GET", "/plan/version").finally(() => planned?.catch(() => null));
    await planned;
    if (sending) return;
    const old = status.get();
    if (!old || old.pulse !== pulse || old.day !== now.day || old.clock !== now.clock || old.demo !== demo) status.set({ pulse, demo, day: now.day, clock: now.clock });
    if (seesPlan && confirmed && !planned) {
      if (version !== confirmed.version || now.day !== DAYS[NOW.day].iso) await load();
      else if (now.clock !== NOW.clock) show({ ...confirmed, plan: { ...confirmed.plan }, calendar: { days: DAYS, now: { day: NOW.day, clock: now.clock } } });
    }
    if (trouble.get()) trouble.set("");
  } catch (error) {
    if (!signedOut(error)) trouble.set(textOf(error));
  }
}

/** Mantiene los datos al día mientras la ventana está a la vista. El programa, solo si la persona puede verlo. */
export function useLive(plan: boolean) {
  useEffect(() => {
    seesPlan = plan;
    let timer: ReturnType<typeof setTimeout>;
    let stopped = false;
    const tick = async () => {
      clearTimeout(timer);
      if (!document.hidden) await refresh();
      if (!stopped) timer = setTimeout(tick, POLL_MS);
    };
    const wake = () => { if (!document.hidden) void tick(); };
    void tick();
    document.addEventListener("visibilitychange", wake);
    return () => {
      stopped = true;
      clearTimeout(timer);
      document.removeEventListener("visibilitychange", wake);
    };
  }, [plan]);
}

export const useShown = () => useSyncExternalStore(shown.subscribe, shown.get, () => null);
export const useStatus = () => useSyncExternalStore(status.subscribe, status.get, () => null);
export const useTrouble = () => useSyncExternalStore(trouble.subscribe, trouble.get, () => "");
/** Las pantallas se montan cuando ya hay plan: lo garantiza `AppShell`. */
export const usePlan = () => useShown()!.plan;

type Send = {
  method?: "POST" | "PUT" | "DELETE";
  path: string;
  body?: unknown;
  /** Con mensaje, avisa al guardar y ofrece deshacer. */
  message?: string;
  undoable?: boolean;
  /** Cómo se ve mientras el servidor responde. */
  optimistic?: (plan: Plan) => Plan;
};

/** Guarda un cambio en el servidor, en orden. Devuelve si quedó guardado; si no, avisa y todo vuelve a como estaba. */
export function commit({ method = "POST", path, body, message, undoable = true, optimistic }: Send): Promise<boolean> {
  /* Deshacer solo vale para el último cambio. */
  dismiss();
  const before = shown.get();
  if (optimistic && before) shown.set({ ...before, plan: optimistic(before.plan) });
  sending++;
  sent++;
  const result = queue.then(async () => {
    try {
      const done = await request<ApiChange>(method, path, body);
      if (done.plan) confirmed = toSnapshot(done.plan);
      sending--;
      if (sending === 0 && confirmed) show(confirmed);
      beat(done.change);
      if (message) notify(message, undoable ? () => void commit({ path: `/changes/${done.change}/undo` }) : undefined);
      return true;
    } catch (error) {
      sending--;
      if (confirmed) show(confirmed);
      if (!signedOut(error)) notify(unsure(error) ? `${textOf(error)} No se sabe si el cambio se guardó: mira cómo quedó antes de repetirlo.` : textOf(error));
      /* Un rechazo suele ser porque otra persona cambió algo: se trae cuanto antes. */
      void refresh();
      return false;
    }
  });
  queue = result;
  return result;
}

export const resetPlan = () => {
  const done = commit({ path: "/demo/reset", message: "Se restauraron los datos de ejemplo.", undoable: false });
  notify("Restaurando los datos de ejemplo.");
  return done;
};

/* ---------- Vistas previas ---------- */

/** Pide un cálculo al servidor cuando cambian los datos. Mientras llega el nuevo, conserva el anterior y lo marca. */
export function usePreview<T>(path: string, body: unknown, convert: (api: never) => T): { data: T | null; pending: boolean; error: string } {
  const version = useShown()!.version;
  const key = body === null ? "" : `${version}|${JSON.stringify(body)}`;
  const [answer, setAnswer] = useState<{ key: string; data: T | null; error: string }>({ key: "", data: null, error: "" });
  const latest = useRef(convert);
  useEffect(() => { latest.current = convert; });
  useEffect(() => {
    if (!key) return;
    const control = new AbortController();
    let timer: ReturnType<typeof setTimeout>;
    const ask = async () => {
      try {
        const api = await request<never>("POST", path, JSON.parse(key.slice(key.indexOf("|") + 1)), control.signal);
        if (!control.signal.aborted) setAnswer({ key, data: latest.current(api), error: "" });
      } catch (error) {
        if (!control.signal.aborted && !signedOut(error)) {
          setAnswer({ key, data: null, error: textOf(error) });
          /* Un corte se arregla solo; un rechazo del servidor, no. */
          if (unsure(error)) timer = setTimeout(ask, POLL_MS);
        }
      }
    };
    timer = setTimeout(ask, 150);
    return () => {
      clearTimeout(timer);
      control.abort();
    };
  }, [key, path]);
  if (!key) return { data: null, pending: false, error: "" };
  return { data: answer.data, pending: answer.key !== key, error: answer.key === key ? answer.error : "" };
}

/* ---------- Listas aparte del plan ---------- */

/** Lee una lista del servidor y la vuelve a leer cuando alguien guarda algo. */
export function useRemote<T>(path: string): { data: T | null; error: string } {
  const pulse = useStatus()?.pulse;
  const [answer, setAnswer] = useState<{ path: string; data: T | null; error: string }>({ path, data: null, error: "" });
  useEffect(() => {
    const control = new AbortController();
    let timer: ReturnType<typeof setTimeout>;
    const ask = async () => {
      try {
        const data = await request<T>("GET", path, undefined, control.signal);
        if (!control.signal.aborted) setAnswer({ path, data, error: "" });
      } catch (error) {
        if (control.signal.aborted || signedOut(error)) return;
        setAnswer((old) => ({ path, data: old.path === path ? old.data : null, error: textOf(error) }));
        if (unsure(error)) timer = setTimeout(ask, POLL_MS);
      }
    };
    void ask();
    return () => {
      clearTimeout(timer);
      control.abort();
    };
  }, [path, pulse]);
  return answer.path === path ? answer : { data: null, error: "" };
}

/* ---------- Avisos ---------- */

type Toast = { id: number; text: string; undo?: () => void };
const toasts = createStore<Toast | null>(null);
let count = 0;

export const notify = (text: string, undo?: () => void) => toasts.set({ id: ++count, text, undo });
export const dismiss = () => toasts.set(null);
export const useToast = () => useSyncExternalStore(toasts.subscribe, toasts.get, () => null);
