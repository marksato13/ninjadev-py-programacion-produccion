"use client";

import Link from "next/link";
import { usePathname } from "next/navigation";
import { createContext, Fragment, useContext, useEffect, useState, type ReactNode } from "react";

import { signOut } from "@/app/acceso/actions";
import { DAYS, dayLabel, hhmm, NOW } from "@/lib/calendar";
import { hours, percent, plural } from "@/lib/format";
import { overdue, overloads } from "@/lib/plan";
import { fold } from "@/lib/portal";
import { areaOf } from "@/lib/reference";
import { allowed, HOME, menuFor, thumbFor, type Entry } from "@/lib/menu";
import { can, isSupervisor } from "@/lib/roles";
import type { User } from "@/lib/session";

import { Assistant, setAssistantOn, useAssistantOn } from "./assistant";
import { Icon } from "./icon";
import { Logo } from "./logo";
import { OppPanel } from "./opp-panel";
import { OrderCancel, OrderEditor } from "./order-editor";
import { PasswordDialog } from "./password-dialog";
import { SecondFactorDialog } from "./second-factor-dialog";
import { dismiss, refresh, resetPlan, useLive, usePlan, useShown, useStatus, useToast, useTrouble } from "./store";
import { ThemeButton } from "./theme-button";
import { Empty, Ghost, Modal, Notice, Swatch } from "./ui";

const Shell = createContext<{ user: User; openOpp: (id: string) => void; editOrder: (id: string) => void; cancelOrder: (id: string) => void } | null>(null);
export const useShell = () => useContext(Shell)!;

/** El detalle de algo cuenta como su lista: «/sistema/cotizaciones/2» marca Cotizaciones. */
const isHere = (path: string, href: string) => path === href || (href !== "/sistema" && path.startsWith(`${href}/`));

/** El menú es largo: al abrirlo, la pantalla actual queda a la vista. */
const showCurrent = (menu: HTMLElement | null) => menu?.querySelector("[aria-current]")?.scrollIntoView({ block: "nearest" });

function Nav({ onNavigate }: { onNavigate?: () => void }) {
  const path = usePathname();
  const { user } = useShell();
  const item = ({ href, label, short, icon }: Entry) => (
    <li key={href}>
      <Link href={href} aria-current={isHere(path, href) ? "page" : undefined} onClick={onNavigate}><Icon name={icon} /><span className="long">{label}</span><span className="short">{short}</span></Link>
    </li>
  );
  return (
    <nav className="menu" aria-label="Principal" ref={showCurrent}>
      <ul>{item(HOME)}</ul>
      {menuFor(user).map((group) => (
        <div key={group.title}>
          <p>{group.title}</p>
          <ul>{group.links.map(item)}</ul>
        </div>
      ))}
    </nav>
  );
}

function ThumbNav() {
  const path = usePathname();
  const { user } = useShell();
  const links = thumbFor(user);
  return (
    <nav className="thumb-nav" aria-label="Pantallas de uso diario">
      <ul style={{ gridTemplateColumns: `repeat(${links.length}, minmax(0, 1fr))` }}>
        {links.map((l) => <li key={l.href}><Link href={l.href} aria-current={isHere(path, l.href) ? "page" : undefined}><Icon name={l.icon} />{l.short}</Link></li>)}
      </ul>
    </nav>
  );
}

const NoAccess = () => (
  <section className="card message">
    <h1>Tu cargo no abre esta pantalla</h1>
    <p>Si la necesitas para tu trabajo, pídele el permiso a quien administra las cuentas.</p>
    <Link className="btn primary" href="/sistema">Ir al inicio</Link>
  </section>
);

export type Alert = { id: string; tone: "bad" | "warn"; title: string; text: string; action: string; href: string };

export function useAlerts(): Alert[] {
  const plan = usePlan();
  const late = overdue(plan);
  const waits = plan.waits.filter((w) => w.closed === null);
  return [
    ...overloads(plan).map(({ area, day, load }): Alert => ({
      id: `${area}-${day}`, tone: "bad",
      title: `${areaOf(area).name} no alcanza el ${dayLabel(day)}`,
      text: `Tiene ${hours(load.load)} de trabajo y ${hours(load.capacity)} de capacidad${Number.isFinite(load.ratio) ? ` (${percent(load.ratio)})` : ""}.`,
      action: "Reprogramar", href: "/sistema/reprogramar",
    })),
    ...(late.length ? [{ id: "late", tone: "warn" as const, title: `${plural(late.length, "actividad atrasada", "actividades atrasadas")}`, text: "Debían haber terminado y les falta avance.", action: "Registrar avance", href: "/sistema/avance#registro" }] : []),
    ...(waits.length ? [{ id: "waits", tone: "warn" as const, title: `${plural(waits.length, "actividad en espera", "actividades en espera")}`, text: "Ciérralas cuando se resuelva el motivo.", action: "Ver las esperas", href: "/sistema/reprogramar?vista=esperas" }] : []),
  ];
}

function AlertsButton() {
  const { length } = useAlerts();
  return (
    <button type="button" className="icon-btn" popoverTarget="alerts" aria-label={`Avisos: ${length}`}>
      <Icon name="bell" />{length ? <span className="count" aria-hidden="true">{length}</span> : null}
    </button>
  );
}

function AlertsPanel() {
  const alerts = useAlerts();
  return (
    <div id="alerts" popover="auto" className="popover" role="region" aria-label="Avisos">
      <h2>Avisos</h2>
      {alerts.length ? (
        <ul className="alert-list">
          {alerts.map((a) => (
            <li key={a.id}><Link href={a.href} className={a.tone} onClick={() => document.getElementById("alerts")?.hidePopover()}><b>{a.title}</b><span>{a.text}</span></Link></li>
          ))}
        </ul>
      ) : <Empty>No hay nada que resolver.</Empty>}
    </div>
  );
}

function SearchDialog({ onClose, onPick }: { onClose: () => void; onPick: (id: string) => void }) {
  const plan = usePlan();
  const [text, setText] = useState("");
  const words = fold(text).trim().split(/\s+/);
  const found = plan.opps.filter((o) => words.every((w) => fold(`${o.id} ${o.order} ${o.product}`).includes(w)));
  return (
    <Modal title="Buscar" onClose={onClose}>
      {(close) => {
        const pick = (id: string) => { close(); onPick(id); };
        return (
          <form className="stack" onSubmit={(e) => { e.preventDefault(); if (found[0]) pick(found[0].id); }}>
            <div className="field">
              <label htmlFor="search">O.P.P., pedido o producto</label>
              <input id="search" type="search" data-focus autoComplete="off" value={text} onChange={(e) => setText(e.target.value)} />
            </div>
            <p className="sr" role="status">{plural(found.length, "resultado")}</p>
            {found.length ? (
              <ul className="results">
                {found.map((opp) => (
                  <li key={opp.id}>
                    <button type="button" onClick={() => pick(opp.id)}>
                      <Swatch color={plan.orders.find((o) => o.id === opp.order)!.color} />
                      <b>{opp.id}</b><span>{opp.product}</span><small>{opp.order}</small>
                    </button>
                  </li>
                ))}
              </ul>
            ) : <Empty>Nada coincide con «{text}». Prueba con el número, por ejemplo 0208.</Empty>}
          </form>
        );
      }}
    </Modal>
  );
}

export function Toast() {
  const toast = useToast();
  return <div className="toast-region" role="status">{toast ? <ToastBody key={toast.id} toast={toast} /> : null}</div>;
}

function ToastBody({ toast }: { toast: NonNullable<ReturnType<typeof useToast>> }) {
  /* Con el puntero o el foco encima no se cierra: da tiempo a leer y a deshacer. */
  const [held, setHeld] = useState(false);
  useEffect(() => {
    if (held) return;
    const timer = setTimeout(dismiss, toast.undo ? 9000 : 5000);
    return () => clearTimeout(timer);
  }, [toast, held]);
  return (
    <div className="toast" onPointerEnter={() => setHeld(true)} onPointerLeave={() => setHeld(false)} onFocus={() => setHeld(true)} onBlur={() => setHeld(false)}>
      <span>{toast.text}</span>
      {toast.undo ? <button type="button" onClick={() => { toast.undo?.(); dismiss(); }}>Deshacer</button> : null}
      <button type="button" className="icon-btn" aria-label="Cerrar el aviso" onClick={dismiss}><Icon name="close" /></button>
    </div>
  );
}

export function AppShell({ user, children }: { user: User; children: ReactNode }) {
  const [opp, openOpp] = useState<string | null>(null);
  const [order, editOrder] = useState<string | null>(null);
  const [cancelling, cancelOrder] = useState<string | null>(null);
  const [password, setPassword] = useState(false);
  const [twoStep, setTwoStep] = useState(false);
  const [menu, setMenu] = useState(false);
  const [search, setSearch] = useState(false);
  const [resetting, setResetting] = useState(false);
  const path = usePathname();
  const seesPlan = can(user, "produccion.ver");
  const edits = can(user, "produccion.editar");
  const shown = useShown();
  const status = useStatus();
  const ready = seesPlan ? shown : status;
  const trouble = useTrouble();
  const assistant = useAssistantOn();
  useLive(seesPlan);
  useEffect(() => {
    if (!seesPlan) return;
    const onKey = (event: KeyboardEvent) => {
      if ((event.ctrlKey || event.metaKey) && event.key.toLowerCase() === "k" && !document.querySelector("dialog[open]")) {
        event.preventDefault();
        setSearch(true);
      }
    };
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, [seesPlan]);
  const initials = user.name.split(/\s+/).map((w) => w[0]).join("").slice(0, 2).toUpperCase();

  return (
    <Shell value={{ user, openOpp, editOrder, cancelOrder }}>
      <a className="skip" href="#contenido">Saltar al contenido</a>
      <div className="app">
        <aside className="sidebar">
          <Link href="/sistema" className="brand"><Logo on="dark" /><span className="sr">, ir al inicio</span></Link>
          <Nav />
        </aside>
        <div className="app-main">
          <header className="topbar">
            <button type="button" className="icon-btn menu-btn" aria-label="Abrir el menú" onClick={() => setMenu(true)}><Icon name="menu" /></button>
            {seesPlan ? <button type="button" className="search-btn" onClick={() => setSearch(true)}><Icon name="search" /><span>Buscar O.P.P. o pedido</span><kbd aria-hidden="true">Ctrl K</kbd></button> : null}
            <p className="now">{shown ? <><span className="when"><b>{DAYS[NOW.day].name} {DAYS[NOW.day].date}</b> {hhmm(NOW.clock)}</span></> : null}{ready?.demo ? <span className="tag">Datos de ejemplo</span> : null}</p>
            <ThemeButton />
            {shown && edits ? <AlertsButton /> : null}
            <button type="button" className="user-btn" popoverTarget="account"><span className="avatar" aria-hidden="true">{initials}</span><span className="user-name">{user.name}</span></button>
          </header>
          {shown && edits ? <AlertsPanel /> : null}
          <div id="account" popover="auto" className="popover" role="region" aria-label="Tu cuenta">
            <p><b>{user.name}</b><br />{user.role_name}</p>
            {ready ? <button type="button" className="btn block" onClick={() => { document.getElementById("account")?.hidePopover(); setPassword(true); }}>Cambiar mi contraseña</button> : null}
            {ready ? <button type="button" className="btn block" onClick={() => { document.getElementById("account")?.hidePopover(); setTwoStep(true); }}>Verificación en dos pasos</button> : null}
            {shown && edits ? <button type="button" className="btn block" onClick={() => { document.getElementById("account")?.hidePopover(); setAssistantOn(!assistant); }}>{assistant ? "Desactivar el asistente" : "Activar el asistente"}</button> : null}
            {shown?.resettable && isSupervisor(user) ? <button type="button" className="btn block" onClick={() => { document.getElementById("account")?.hidePopover(); setResetting(true); }}>Restaurar los datos de ejemplo</button> : null}
            <form action={signOut}><button className="btn primary block">Cerrar sesión</button></form>
          </div>
          <main id="contenido" tabIndex={-1}>
            {trouble ? (
              <Notice tone="bad" live title={trouble} actions={<button type="button" className="btn" onClick={() => void refresh()}>Reintentar ahora</button>}>
                <p>{ready ? "Lo que ves puede no estar al día y los cambios no se guardan." : "Los datos no se pudieron cargar."} Se vuelve a intentar cada pocos segundos.</p>
              </Notice>
            ) : null}
            {/* Al cambiar de día se montan de nuevo: sus selectores guardan posiciones del calendario. */}
            {!allowed(user, path) ? <NoAccess /> : ready ? <Fragment key={shown ? `${DAYS[0].iso}|${DAYS[NOW.day].iso}|${DAYS.length}` : "sin-programa"}>{children}</Fragment> : trouble ? null : <Ghost />}
          </main>
        </div>
      </div>
      <ThumbNav />
      {menu ? <Modal title="Menú" kind="drawer" onClose={() => setMenu(false)}>{(close) => <Nav onNavigate={close} />}</Modal> : null}
      {shown && search ? <SearchDialog onClose={() => setSearch(false)} onPick={openOpp} /> : null}
      {resetting ? (
        <Modal title="¿Restaurar los datos de ejemplo?" onClose={() => setResetting(false)}>
          {(close) => (
            <div className="stack">
              <p>Se borra todo lo que se haya guardado en esta base, para todas las personas: pedidos registrados, avances, entregas y cambios de programa. No se puede deshacer.</p>
              <div className="row end"><button type="button" className="btn" onClick={close}>Conservar los datos</button><button type="button" className="btn primary" onClick={() => { close(); void resetPlan(); }}>Borrar y restaurar el ejemplo</button></div>
            </div>
          )}
        </Modal>
      ) : null}
      {shown && opp ? <OppPanel key={opp} id={opp} onClose={() => openOpp(null)} /> : null}
      {shown && order ? <OrderEditor key={order} id={order} onClose={() => editOrder(null)} /> : null}
      {shown && cancelling ? <OrderCancel key={cancelling} id={cancelling} onClose={() => cancelOrder(null)} /> : null}
      {ready && twoStep ? <SecondFactorDialog onClose={() => setTwoStep(false)} /> : null}
      {ready && password ? <PasswordDialog onClose={() => setPassword(false)} /> : null}
      {shown && edits && assistant ? <Assistant /> : null}
      <Toast />
    </Shell>
  );
}
