"use client";

import { useEffect, useRef, useState } from "react";

import type { Mood, Robot } from "./robot";

/* eslint-disable @next/next/no-img-element -- ya van en WebP y a su tamaño */

/** El robot de cuerpo entero, saludando, para páginas vacías o de error. */
export const RobotPicture = () => <img className="robot" src="/mascota/robot.webp" alt="" width={480} height={480} />;

/** El robot. Mientras carga el 3D, o si el equipo no puede con él, se ve su retrato. */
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
        const mounted = await mountRobot(host.current, matchMedia("(prefers-reduced-motion: reduce)").matches, () => setReady(false));
        if (gone) return mounted?.stop();
        robot.current = mounted;
        setReady(mounted !== null);
      } catch { /* sin conexión para bajarlo: se queda el retrato */ }
    }, 600);
    return () => {
      gone = true;
      clearTimeout(timer);
      robot.current?.stop();
      robot.current = null;
    };
  }, []);

  useEffect(() => { if (ready) robot.current?.play(mood); }, [mood, turn, ready]);

  return <span ref={host} className={`mascot${ready ? " ready" : ""}`} aria-hidden="true"><img src="/mascota/busto.webp" alt="" width={200} height={200} /></span>;
}
