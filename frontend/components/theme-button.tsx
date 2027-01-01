"use client";

import { useSyncExternalStore } from "react";

import { THEME_KEY } from "@/lib/theme";

import { Icon } from "./icon";

const EVENT = "tema";
const subscribe = (listen: () => void) => {
  addEventListener(EVENT, listen);
  return () => removeEventListener(EVENT, listen);
};
const isDark = () => document.documentElement.dataset.theme === "dark";

/** Cambia entre claro y oscuro y lo recuerda en este equipo. Vale a la vez para la web, el acceso y el portal. */
export function ThemeButton() {
  const dark = useSyncExternalStore(subscribe, isDark, () => false);
  const label = dark ? "Cambiar a modo claro" : "Cambiar a modo oscuro";
  const change = () => {
    const theme = dark ? "light" : "dark";
    document.documentElement.dataset.theme = theme;
    try { localStorage.setItem(THEME_KEY, theme); } catch { /* sin permiso para guardar: dura hasta recargar */ }
    dispatchEvent(new Event(EVENT));
  };
  return <button type="button" className="icon-btn theme-btn" aria-label={label} title={label} onClick={change}><Icon name={dark ? "sun" : "moon"} size={22} /></button>;
}
