"use client";

import { useSyncExternalStore } from "react";

import { samplePlan } from "@/lib/sample";
import type { Plan } from "@/lib/types";

/*
 * Mientras no exista la API (#71), el plan vive en este navegador.
 * Los números de pregunta abierta entran como parámetros en cada pantalla.
 */
const KEY = "programacion-plan-v1";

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

const initial = samplePlan();
const plan = createStore(initial);
let loaded = false;

function load() {
  loaded = true;
  try {
    const saved = JSON.parse(localStorage.getItem(KEY) ?? "null") as Plan | null;
    if (saved && Array.isArray(saved.tasks) && Array.isArray(saved.baseline)) plan.set(saved);
  } catch {
    /* Sin almacenamiento o con datos dañados se empieza desde el ejemplo. */
  }
}

function subscribe(listener: () => void) {
  const stop = plan.subscribe(listener);
  if (!loaded) load();
  const other = (event: StorageEvent) => {
    if (event.key === KEY || event.key === null) {
      dismiss();
      plan.set(event.newValue ? (JSON.parse(event.newValue) as Plan) : initial);
    }
  };
  window.addEventListener("storage", other);
  return () => {
    stop();
    window.removeEventListener("storage", other);
  };
}

export const usePlan = () => useSyncExternalStore(subscribe, plan.get, () => initial);

function save(next: Plan): boolean {
  plan.set(next);
  try {
    localStorage.setItem(KEY, JSON.stringify(next));
    return true;
  } catch {
    notify("No se pudo guardar en este navegador. El cambio se perderá al cerrar.");
    return false;
  }
}

/** Aplica un cambio. Con mensaje, avisa y ofrece deshacerlo. */
export function commit(change: (plan: Plan) => Plan, message?: string) {
  const before = plan.get();
  /* Deshacer devuelve el plan entero: si hay otro cambio después, el aviso anterior ya no vale. */
  dismiss();
  if (save(change(before)) && message) notify(message, () => save(before));
}

export const resetPlan = () => commit(() => samplePlan(), "Se restauraron los datos de ejemplo.");

type Toast = { id: number; text: string; undo?: () => void };
const toasts = createStore<Toast | null>(null);
let count = 0;

export const notify = (text: string, undo?: () => void) => toasts.set({ id: ++count, text, undo });
export const dismiss = () => toasts.set(null);
export const useToast = () => useSyncExternalStore(toasts.subscribe, toasts.get, () => null);
