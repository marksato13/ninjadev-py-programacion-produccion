"use client";

import { useEffect, useRef, useState } from "react";

import type { Mood, Robot } from "./robot";

/** El robot. Mientras carga el 3D, o si el equipo no puede con él, se ve el mismo robot dibujado. */
export function Mascot({ mood, turn }: { mood: Mood; turn: number }) {
  const host = useRef<HTMLSpanElement>(null);
  const robot = useRef<Robot | null>(null);
  const [ready, setReady] = useState(false);

  useEffect(() => {
    let gone = false;
    /* three pesa más que el resto de la pantalla: se pide cuando ya no estorba. */
    const timer = setTimeout(async () => {
      try {
        const { mountRobot } = await import("./robot");
        if (gone || !host.current) return;
        robot.current = mountRobot(host.current, matchMedia("(prefers-reduced-motion: reduce)").matches, () => setReady(false));
        setReady(robot.current !== null);
      } catch { /* sin conexión para bajarlo: se queda el dibujo */ }
    }, 600);
    return () => {
      gone = true;
      clearTimeout(timer);
      robot.current?.stop();
      robot.current = null;
    };
  }, []);

  useEffect(() => { if (ready) robot.current?.play(mood); }, [mood, turn, ready]);

  return (
    <span ref={host} className={`mascot${ready ? " ready" : ""}`} aria-hidden="true">
      <svg viewBox="0 0 64 64">
        <path fill="#8b8b86" d="M9 28h6v9H9zM49 28h6v9h-6zM14 47h6v11h-6zM44 47h6v11h-6zM28 42h8v5h-8z" />
        <rect x="13" y="20" width="38" height="24" rx="7" fill="#f4f3ee" stroke="#8b8b86" />
        <rect x="18" y="26" width="28" height="14" rx="4" fill="#1b1b1a" />
        <circle cx="26" cy="33" r="3" fill="#ffcd57" /><circle cx="38" cy="33" r="3" fill="#ffcd57" />
        <path fill="#f7a600" d="M15 20a17 14 0 0 1 34 0h4v3H11v-3zM20 50h24v7H20z" />
        <path fill="#f4f3ee" d="M20 46h24v4H20zM20 57h24v4H20z" />
      </svg>
    </span>
  );
}
