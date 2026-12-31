"use client";

import Link from "next/link";

import { menuFor } from "@/lib/menu";
import { GREETING, skyAt } from "@/lib/portal";
import { can } from "@/lib/roles";

import { useShell } from "../shell";
import { useStatus } from "../store";
import { Sign } from "../ui";
import { Home } from "./home";

/** Quien lleva la producción abre en la planta; las demás áreas, en sus propias pantallas. */
export function Start() {
  const { user } = useShell();
  const clock = useStatus()?.clock;
  if (can(user, "produccion.editar")) return <Home />;
  const sky = skyAt(clock ?? 12 * 60);
  return (
    <>
      <header className={`hero ${sky}`}>
        <div><h1>{clock === undefined ? "Hola" : GREETING[sky]}, {user.name}</h1><p>{user.role_name}. Esto es lo que puedes abrir.</p></div>
      </header>
      <nav aria-label="Tus pantallas" className="doors loose">
        <ul>{menuFor(user).flatMap((group) => group.links).map((l) => <li key={l.href}><Link href={l.href}><Sign icon={l.icon} /><b>{l.label}</b></Link></li>)}</ul>
      </nav>
    </>
  );
}
