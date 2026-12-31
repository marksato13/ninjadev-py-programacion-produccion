"use client";

import Link from "next/link";
import { useEffect, useRef, useState, useSyncExternalStore, type FormEvent } from "react";

import { reply, STARTERS, understand, type Action, type Intent, type Reply } from "@/lib/assistant";

import { Icon } from "./icon";
import { Mascot } from "./mascot";
import type { Mood } from "./robot";
import { useShell } from "./shell";
import { commit, usePlan } from "./store";

/* ---------- Encendido o apagado, en este equipo ---------- */

const KEY = "asistente";
const listeners = new Set<() => void>();
const subscribe = (listener: () => void) => {
  listeners.add(listener);
  window.addEventListener("storage", listener);
  return () => { listeners.delete(listener); window.removeEventListener("storage", listener); };
};
/** Si el navegador no deja guardar, vale mientras la página siga abierta. */
let memory = true;
const read = () => {
  try { return localStorage.getItem(KEY) !== "no"; } catch { return memory; }
};
export const useAssistantOn = () => useSyncExternalStore(subscribe, read, () => false);
export function setAssistantOn(on: boolean) {
  memory = on;
  try { localStorage.setItem(KEY, on ? "si" : "no"); } catch { /* vale `memory` */ }
  listeners.forEach((listener) => listener());
}

/* ---------- Conversación ---------- */

type Message = { id: number; asked: string; intent: Intent; reply: Reply; done?: boolean };

const WELCOME: Reply = { text: "Pregúntame por una O.P.P., el trabajo de un área o lo que está atrasado. También preparo cambios: tú los confirmas.", next: STARTERS };

function Answer({ message, last, busy, ask, run, leave }: {
  message: Pick<Message, "reply" | "done">; last: boolean; busy: boolean; ask: (label: string, intent: Intent) => void; run: (action: Action) => void; leave: () => void;
}) {
  const { openOpp } = useShell();
  const { text, items, links, next, actions } = message.reply;
  return (
    <div className="answer">
      <p>{text}</p>
      {items?.length ? (
        <ul>
          {items.map(({ title, text: detail, opp }, i) => (
            <li key={i}>{opp ? <button type="button" className="link" onClick={() => openOpp(opp)}>{title}</button> : <b>{title}</b>}<span>{detail}</span></li>
          ))}
        </ul>
      ) : null}
      {/* Solo se puede confirmar lo último que se respondió: lo anterior pudo quedar viejo. */}
      {last && !message.done && actions?.length ? <div className="row">{actions.map((a) => <button key={a.label} type="button" className="btn primary small" disabled={busy} onClick={() => run(a)}>{a.label}</button>)}</div> : null}
      {last && next?.length ? <div className="row">{next.map((n) => <button key={n.label} type="button" className="btn small" disabled={busy} onClick={() => ask(n.label, n.intent)}>{n.label}</button>)}</div> : null}
      {links?.length ? <div className="row">{links.map((l) => <Link key={l.href} className="link" href={l.href} onClick={leave}>{l.label}</Link>)}</div> : null}
    </div>
  );
}

/** Con el dedo, el robot se aparta al bajar por la página y vuelve al subir: no tapa lo que se lee. */
function useAway() {
  const [away, setAway] = useState(false);
  useEffect(() => {
    let last = window.scrollY;
    const onScroll = () => {
      const now = window.scrollY;
      if (Math.abs(now - last) < 8) return;
      setAway(now > last && now > 40);
      last = now;
    };
    window.addEventListener("scroll", onScroll, { passive: true });
    return () => window.removeEventListener("scroll", onScroll);
  }, []);
  return away;
}

export function Assistant() {
  const plan = usePlan();
  const [open, setOpen] = useState(false);
  const [list, setList] = useState<Message[]>([]);
  const [text, setText] = useState("");
  const [busy, setBusy] = useState(false);
  const away = useAway();
  const [{ mood, turn }, setGesture] = useState<{ mood: Mood; turn: number }>({ mood: "rest", turn: 0 });
  const bot = useRef<HTMLButtonElement>(null);
  const field = useRef<HTMLInputElement>(null);
  const log = useRef<HTMLDivElement>(null);
  const count = useRef(0);
  const gesture = (next: Mood) => setGesture((old) => ({ mood: next, turn: old.turn + 1 }));

  useEffect(() => {
    /* Con el dedo no se enfoca el campo: abriría el teclado encima de la respuesta. */
    if (open && matchMedia("(pointer: fine)").matches) field.current?.focus();
  }, [open]);
  useEffect(() => {
    const box = log.current, newest = box?.lastElementChild as HTMLElement | null;
    if (box && newest && list.length) box.scrollTop = newest.offsetTop - box.offsetTop - 12;
  }, [list, open]);

  const add = (asked: string, intent: Intent, answer: Reply) => setList((old) => [...old.slice(-19), { id: ++count.current, asked, intent, reply: answer }]);
  const ask = (asked: string, intent: Intent) => { add(asked, intent, reply(intent, plan)); gesture("think"); };
  const submit = (event: FormEvent) => {
    event.preventDefault();
    const asked = text.trim();
    if (!asked || busy) return;
    setText("");
    ask(asked, understand(asked, plan));
  };
  const close = () => { setOpen(false); bot.current?.focus(); };
  /** En el teléfono el panel tapa la pantalla a la que se va. */
  const leave = () => { if (matchMedia("(width < 900px)").matches) setOpen(false); };

  async function run(message: Message, action: Action) {
    /* Entre la respuesta y el botón otra persona pudo guardar algo: se confirma sobre lo que hay ahora. */
    const now = reply(message.intent, plan);
    if (now.text !== message.reply.text || JSON.stringify(now.actions) !== JSON.stringify(message.reply.actions)) {
      return add("", message.intent, { ...now, text: `El programa cambió mientras tanto. Ahora: ${now.text}` });
    }
    setBusy(true);
    const saved = await commit({ ...action.send, message: action.done, undoable: action.undoable });
    setBusy(false);
    setList((old) => old.map((m) => (m.id === message.id ? { ...m, done: saved } : m)));
    if (!saved) return;
    add("", { kind: "ayuda" }, { text: `${action.done}${action.undoable ? " Puedes deshacerlo en el aviso." : ""}`, links: action.send.path === "/mails/prepare" ? [{ label: "Ver en Correo", href: "/sistema/correo" }] : undefined });
    gesture("done");
    field.current?.focus({ preventScroll: true });
  }

  return (
    <aside className={`assistant${open ? " open" : away ? " away" : ""}`} aria-label="Asistente" onKeyDown={(e) => { if (open && e.key === "Escape") { e.stopPropagation(); close(); } }}>
      <button ref={bot} type="button" className="bot" aria-expanded={open} aria-controls="assistant-panel" aria-label={open ? "Cerrar el asistente" : "Abrir el asistente"} onClick={() => { if (!open) gesture("hello"); setOpen(!open); }}>
        <Mascot mood={mood} turn={turn} />
      </button>
      <section id="assistant-panel" className="assistant-panel" hidden={!open} aria-labelledby="assistant-title">
        <header>
          <div><h2 id="assistant-title">Asistente</h2><small>Funciona sin IA</small></div>
          <button type="button" className="btn quiet small" onClick={() => setAssistantOn(false)}>Desactivar</button>
          <button type="button" className="icon-btn" aria-label="Cerrar" onClick={close}><Icon name="close" /></button>
        </header>
        <div ref={log} className="assistant-log" role="log" aria-label="Conversación" tabIndex={0}>
          <Answer message={{ reply: WELCOME }} last={!list.length} busy={busy} ask={ask} run={() => undefined} leave={leave} />
          {list.map((m, i) => (
            <div key={m.id} className="exchange">
              {m.asked ? <p className="asked"><span className="sr">Tú: </span>{m.asked}</p> : null}
              <Answer message={m} last={i === list.length - 1} busy={busy} ask={ask} run={(a) => void run(m, a)} leave={leave} />
            </div>
          ))}
        </div>
        <form onSubmit={submit}>
          <label htmlFor="assistant-text" className="sr">Pregunta o encargo</label>
          <input ref={field} id="assistant-text" autoComplete="off" maxLength={200} placeholder="¿Cuándo termina OPP-0208?" value={text} onChange={(e) => setText(e.target.value)} />
          <button className="btn primary" disabled={busy}>Preguntar</button>
        </form>
      </section>
    </aside>
  );
}
