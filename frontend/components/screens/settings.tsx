"use client";

import Link from "next/link";
import { useEffect, useState, type FormEvent } from "react";

import { request, type ApiAccount, type ApiHistory, type ApiHoliday, type ApiMailbox, type ApiPasswordLink, type ApiRoles, type ApiType } from "@/lib/api";
import { DAYS, isoLabel, NEXT, NOW } from "@/lib/calendar";
import { plural } from "@/lib/format";
import { fold } from "@/lib/portal";
import { areaOf, AREAS } from "@/lib/reference";
import { can, isSupervisor } from "@/lib/roles";
import { MIN_PASSWORD } from "@/lib/session";

import { useShell } from "../shell";
import { commit, notify, useRemote, useStatus } from "../store";
import { Empty, Modal, Notice, PageHead, Pill, Segmented } from "../ui";

export type View = "registro" | "feriados" | "catalogo" | "correo" | "cuentas" | "permisos";

export function Settings({ initial }: { initial: View }) {
  const { user } = useShell();
  const [chosen, setView] = useState<View>(initial);
  const boss = isSupervisor(user);
  const change = (next: View) => {
    setView(next);
    /* La vista queda en la dirección: se puede recargar o guardar como favorita. */
    history.replaceState(null, "", `/sistema/ajustes?vista=${next}`);
  };
  const options: { value: View; label: string }[] = [
    { value: "registro", label: "Registro de cambios" },
    ...(can(user, "produccion.ver") ? [{ value: "feriados" as const, label: "Feriados" }, { value: "catalogo" as const, label: "Catálogo" }, { value: "correo" as const, label: "Correo" }] : []),
    ...(can(user, "cuentas.editar") ? [{ value: "cuentas" as const, label: "Cuentas" }, { value: "permisos" as const, label: "Cargos y permisos" }] : []),
  ];
  const view = options.some((o) => o.value === chosen) ? chosen : "registro";
  return (
    <>
      <PageHead icon="settings" title="Ajustes y registro">Quién cambió qué, qué días no se trabaja, cómo se llama cada actividad y quién puede hacer cada cosa.</PageHead>
      <Segmented label="Qué quieres ver" value={view} onChange={change} options={options} />
      {view === "registro" ? <History /> : view === "feriados" ? <Holidays boss={boss} /> : view === "catalogo" ? <Catalog /> : view === "correo" ? <MailRules boss={boss} /> : view === "cuentas" ? <Accounts /> : <Permissions />}
    </>
  );
}

const Failed = ({ text }: { text: string }) => <Notice tone="bad" live title={text}><p>La lista no se pudo cargar.</p></Notice>;
const Loading = () => <div className="ghost" role="status"><span className="sr">Cargando la lista</span></div>;

/* ---------- Registro de cambios (RNF-03) ---------- */

const KINDS: Record<string, string> = {
  pedido: "Pedido nuevo", edicion: "Pedido corregido", anulacion: "Pedido anulado", reprogramacion: "Reprogramación", avance: "Avance", espera: "Espera", entrega: "Entrega",
  personas: "Personas", presentes: "Presentes", horas_extra: "Horas extra", plantilla: "Plantilla", feriado: "Feriado", catalogo: "Catálogo",
  cuenta: "Cuenta", permisos: "Permisos", solicitud: "Solicitudes", cliente: "Clientes", cotizacion: "Cotizaciones", material: "Materiales", reserva: "Reservas de material", movimiento: "Movimientos de almacén", proveedor: "Proveedores", requerimiento: "Requerimientos", orden_compra: "Órdenes de compra", recepcion: "Recepciones", inspeccion: "Inspecciones", no_conformidad: "No conformidades", revision: "Lista de revisión", despacho: "Despachos", cuadrilla: "Cuadrillas", instalacion: "Instalaciones", maquina: "Máquinas", mantenimiento: "Mantenimiento", web: "Web pública", correo: "Correo", deshacer: "Deshecho", ejemplo: "Ejemplo",
};
const when = new Intl.DateTimeFormat("es-PE", { timeZone: "America/Lima", day: "numeric", month: "short", year: "numeric", hour: "2-digit", minute: "2-digit", hourCycle: "h23" });

function History() {
  const [kind, setKind] = useState("");
  return (
    <section className="stack">
      <div className="toolbar card"><div className="field"><label htmlFor="h-kind">Tipo de cambio</label>
        <select id="h-kind" value={kind} onChange={(e) => setKind(e.target.value)}><option value="">Todos</option>{Object.entries(KINDS).map(([id, name]) => <option key={id} value={id}>{name}</option>)}</select></div></div>
      <Changes key={kind} kind={kind} />
    </section>
  );
}

function Changes({ kind }: { kind: string }) {
  const query = `/changes?limit=50${kind ? `&kind=${kind}` : ""}`;
  const pulse = useStatus()?.pulse;
  const [list, setList] = useState<ApiHistory | null>(null);
  const [error, setError] = useState("");
  const [busy, setBusy] = useState(false);
  useEffect(() => {
    const control = new AbortController();
    request<ApiHistory>("GET", query, undefined, control.signal).then((page) => {
      setError("");
      /* Lo nuevo entra arriba y lo que ya se había cargado se queda, salvo que quede un hueco en medio. */
      setList((old) => {
        const top = old?.changes[0]?.id;
        /* Si lo último es anterior a lo que se veía, se restauró una copia de la base: vale la del servidor. */
        if (!old || top === undefined || page.changes[0]?.id < top || !page.changes.some((c) => c.id <= top)) return page;
        return { changes: [...page.changes.filter((c) => c.id > top), ...old.changes], more: old.more };
      });
    }).catch((e: unknown) => { if (!control.signal.aborted) setError(e instanceof Error ? e.message : "Algo falló."); });
    return () => control.abort();
  }, [query, pulse]);

  const older = async () => {
    setBusy(true);
    try {
      const page = await request<ApiHistory>("GET", `${query}&before=${list!.changes.at(-1)!.id}`);
      setList((old) => ({ changes: [...old!.changes, ...page.changes], more: page.more }));
    } catch (e) {
      notify(e instanceof Error ? e.message : "Algo falló.");
    }
    setBusy(false);
  };

  if (!list) return error ? <Failed text={error} /> : <Loading />;
  if (!list.changes.length) return <Empty>No hay cambios de este tipo.</Empty>;
  return (
    <div className="card table-card">
      <div className="table-wrap">
        <table className="table">
          <caption className="sr">Cambios guardados, del más nuevo al más antiguo</caption>
          <thead><tr><th scope="col">Cuándo</th><th scope="col">Quién</th><th scope="col">Tipo</th><th scope="col">Qué cambió</th></tr></thead>
          <tbody>
            {list.changes.map((c) => (
              <tr key={c.id}>
                <td data-label="Cuándo" className="nowrap">{when.format(new Date(c.at))}</td>
                <td data-label="Quién">{c.who}</td>
                <td data-label="Tipo">{KINDS[c.kind] ?? c.kind}</td>
                <td data-label="Qué cambió" className="wide">{c.summary}{c.reason ? <small>Motivo: {c.reason}</small> : null}</td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>
      {list.more ? <p className="table-more"><button type="button" className="btn" disabled={busy} onClick={older}>Ver cambios más antiguos</button></p> : null}
    </div>
  );
}

/* ---------- Feriados (RN-09) ---------- */

function Holidays({ boss }: { boss: boolean }) {
  const { data, error } = useRemote<ApiHoliday[]>("/holidays");
  const today = DAYS[NOW.day].iso;
  const [day, setDay] = useState("");
  const [name, setName] = useState("");
  const [tried, setTried] = useState(false);
  const [saving, setSaving] = useState(false);
  const wrong = { day: day > today ? "" : "Elige un día desde mañana.", name: name.trim() ? "" : "Escribe qué feriado es." };

  const save = async (event: FormEvent) => {
    event.preventDefault();
    setTried(true);
    if (wrong.day || wrong.name) return document.getElementById(wrong.day ? "ho-day" : "ho-name")?.focus();
    setSaving(true);
    const saved = await commit({ path: "/holidays", body: { day, name: name.trim() }, message: `El ${isoLabel(day)} no se trabaja.` });
    setSaving(false);
    if (!saved) return;
    setDay("");
    setName("");
    setTried(false);
  };

  return (
    <section className="stack">
      {boss ? (
        <form className="card toolbar" noValidate onSubmit={save}>
          <div className="field"><label htmlFor="ho-day">Día sin trabajo</label>
            <input id="ho-day" type="date" min={DAYS[NEXT].iso} value={day} onChange={(e) => setDay(e.target.value)} aria-invalid={tried && wrong.day ? true : undefined} aria-describedby={tried && wrong.day ? "ho-day-error" : undefined} />
            {tried && wrong.day ? <p className="error" id="ho-day-error" role="alert">{wrong.day}</p> : null}</div>
          <div className="field grow"><label htmlFor="ho-name">Nombre del feriado</label>
            <input id="ho-name" maxLength={80} autoComplete="off" value={name} onChange={(e) => setName(e.target.value)} aria-invalid={tried && wrong.name ? true : undefined} aria-describedby={tried && wrong.name ? "ho-name-error" : undefined} />
            {tried && wrong.name ? <p className="error" id="ho-name-error" role="alert">{wrong.name}</p> : null}</div>
          <button className="btn primary" disabled={saving}>Añadir feriado</button>
        </form>
      ) : <p className="muted">Los feriados los pone supervisión.</p>}
      {error ? <Failed text={error} /> : null}
      {!data ? (error ? null : <Loading />) : data.length ? (
        <div className="card table-card"><div className="table-wrap"><table className="table">
          <caption className="sr">Feriados</caption>
          <thead><tr><th scope="col">Día</th><th scope="col">Feriado</th><th scope="col">Trabajo programado</th><th scope="col"><span className="sr">Acciones</span></th></tr></thead>
          <tbody>
            {data.map((h) => (
              <tr key={h.id}>
                <th scope="row">{isoLabel(h.day)} {h.day.slice(0, 4)}</th>
                <td data-label="Feriado">{h.name}</td>
                <td data-label="Trabajo programado">{h.activities && h.day > today ? <Link href="/sistema/reprogramar">Reprogramar {plural(h.activities, "actividad", "actividades")}</Link> : "Nada"}</td>
                <td>{boss && h.day > today ? <button type="button" className="btn small" onClick={() => void commit({ method: "DELETE", path: `/holidays/${h.id}`, message: `El ${isoLabel(h.day)} vuelve a trabajarse.` })}>Quitar<span className="sr"> el {isoLabel(h.day)}</span></button> : null}</td>
              </tr>
            ))}
          </tbody>
        </table></div></div>
      ) : <Empty>No hay feriados. Todos los días del horario se programan.</Empty>}
      <p className="muted">En un feriado no se programa trabajo nuevo. Lo que ya estaba puesto ese día no se mueve solo: aparece como aviso hasta que reprogrames.</p>
    </section>
  );
}

/* ---------- Catálogo (RF-15) ---------- */

function Catalog() {
  const { data, error } = useRemote<ApiType[]>("/catalog");
  const [text, setText] = useState("");
  const [area, setArea] = useState("");
  const [editing, setEditing] = useState<ApiType | "new" | null>(null);
  const words = fold(text).trim().split(/\s+/);
  const found = data?.filter((t) => (!area || t.area === area) && words.every((w) => fold(`${t.code} ${t.name}`).includes(w)));
  const missing = data?.filter((t) => !t.code).length ?? 0;
  return (
    <section className="stack">
      <div className="card toolbar">
        <div className="field grow"><label htmlFor="ca-text">Buscar por nombre o código</label><input id="ca-text" type="search" autoComplete="off" value={text} onChange={(e) => setText(e.target.value)} /></div>
        <div className="field"><label htmlFor="ca-area">Área</label><select id="ca-area" value={area} onChange={(e) => setArea(e.target.value)}><option value="">Todas</option>{AREAS.map((a) => <option key={a.id} value={a.id}>{a.name}</option>)}</select></div>
        <button type="button" className="btn primary" onClick={() => setEditing("new")}>Añadir actividad</button>
      </div>
      {error ? <Failed text={error} /> : null}
      {data && found ? <p className="muted" role="status">{plural(found.length, "actividad", "actividades")}{missing ? `. ${missing} sin código.` : "."} Al pegar un desglose vale el nombre o el código.</p> : null}
      {!found ? (error ? null : <Loading />) : found.length ? (
        <div className="card table-card"><div className="table-wrap"><table className="table">
          <caption className="sr">Catálogo de actividades</caption>
          <thead><tr><th scope="col">Actividad</th><th scope="col">Código</th><th scope="col">Área</th><th scope="col" className="num">Usos</th><th scope="col"><span className="sr">Acciones</span></th></tr></thead>
          <tbody>
            {found.map((t) => (
              <tr key={t.id}>
                <th scope="row">{t.name}</th>
                <td data-label="Código">{t.code || <span className="muted">Sin código</span>}</td>
                <td data-label="Área">{areaOf(t.area).name}</td>
                <td data-label="Usos" className="num">{t.uses}</td>
                <td><button type="button" className="btn small" onClick={() => setEditing(t)}>Corregir<span className="sr"> {t.name}, {areaOf(t.area).name}</span></button></td>
              </tr>
            ))}
          </tbody>
        </table></div></div>
      ) : <Empty>Ninguna actividad coincide. Las nuevas se añaden solas al registrar un pedido.</Empty>}
      {editing ? <TypeDialog item={editing === "new" ? null : editing} area={area || AREAS[0].id} onClose={() => setEditing(null)} /> : null}
    </section>
  );
}

function TypeDialog({ item, area: first, onClose }: { item: ApiType | null; area: string; onClose: () => void }) {
  const [area, setArea] = useState(item?.area ?? first);
  const [name, setName] = useState(item?.name ?? "");
  const [code, setCode] = useState(item?.code ?? "");
  const [tried, setTried] = useState(false);
  const [saving, setSaving] = useState(false);
  return (
    <Modal title={item ? "Corregir actividad" : "Añadir actividad"} onClose={onClose}>
      {(close) => {
        const save = async (event: FormEvent) => {
          event.preventDefault();
          setTried(true);
          if (!name.trim()) return document.getElementById("ty-name")?.focus();
          setSaving(true);
          const data = { name: name.trim(), code: code.trim() };
          const saved = await commit(item
            ? { method: "PUT", path: `/catalog/${item.id}`, body: data, message: `${data.name}: catálogo corregido.` }
            : { path: "/catalog", body: { ...data, area }, message: `${data.name} añadida al catálogo.` });
          setSaving(false);
          if (saved) close();
        };
        return (
          <form className="stack" noValidate onSubmit={save}>
            {item ? <p>{areaOf(item.area).name}, {plural(item.uses, "uso")}</p> : (
              <div className="field"><label htmlFor="ty-area">Área de la actividad</label><select id="ty-area" value={area} onChange={(e) => setArea(e.target.value)}>{AREAS.map((a) => <option key={a.id} value={a.id}>{a.name}</option>)}</select></div>
            )}
            <div className="field"><label htmlFor="ty-name">Nombre</label>
              <input id="ty-name" data-focus maxLength={200} autoComplete="off" value={name} onChange={(e) => setName(e.target.value)} aria-invalid={tried && !name.trim() ? true : undefined} aria-describedby={tried && !name.trim() ? "ty-name-error" : undefined} />
              {tried && !name.trim() ? <p className="error" id="ty-name-error" role="alert">Escribe el nombre de la actividad.</p> : null}</div>
            <div className="field"><label htmlFor="ty-code">Código (opcional)</label><input id="ty-code" maxLength={40} autoComplete="off" value={code} onChange={(e) => setCode(e.target.value)} /></div>
            {item?.uses ? <p className="muted">El nombre nuevo se verá en todos los pedidos que usan esta actividad.</p> : null}
            <div className="row end"><button type="button" className="btn" onClick={close}>Cancelar</button><button className="btn primary" disabled={saving}>{item ? "Guardar cambios" : "Añadir al catálogo"}</button></div>
          </form>
        );
      }}
    </Modal>
  );
}

/* ---------- Correo: de quién se acepta y cuánto se guarda ---------- */

const MIN_DAYS = 7;
const MAX_DAYS = 365;
/* Lo que sigue al arroba debe ser un dominio entero; el servidor lo vuelve a comprobar. */
const ADDRESS = /^[^\s@,;<>*]*@[^\s@,;<>*]+\.[a-z]{2,}$/i;

function MailRules({ boss }: { boss: boolean }) {
  const { data, error } = useRemote<ApiMailbox>("/mailbox");
  if (!data) return error ? <Failed text={error} /> : <Loading />;
  return (
    <section className="stack">
      {data.state === "apagado" ? <Notice tone="idle" title="Buzón sin conectar"><p>Puedes dejar esto listo. No entra ningún correo hasta que se conecte el buzón de la empresa.</p></Notice> : null}
      {data.state === "falla" ? <Notice tone="bad" title="No se pudo leer el buzón"><p>{data.problem}</p></Notice> : null}
      {boss ? null : <p className="muted">Los remitentes y el plazo los pone supervisión.</p>}
      <Senders boss={boss} senders={data.senders} />
      <Keep key={data.days} boss={boss} days={data.days} />
    </section>
  );
}

function Senders({ boss, senders }: { boss: boolean; senders: ApiMailbox["senders"] }) {
  const [address, setAddress] = useState("");
  const [tried, setTried] = useState(false);
  const [saving, setSaving] = useState(false);
  const wrong = tried && !ADDRESS.test(address.trim());
  const save = async (event: FormEvent) => {
    event.preventDefault();
    setTried(true);
    if (!ADDRESS.test(address.trim())) return document.getElementById("ma-address")?.focus();
    setSaving(true);
    const saved = await commit({ path: "/mailbox/senders", body: { address: address.trim() }, message: `Se aceptan correos de ${address.trim().toLowerCase()}.` });
    setSaving(false);
    if (!saved) return;
    setAddress("");
    setTried(false);
  };
  return (
    <>
      {boss ? (
        <form className="card toolbar" noValidate onSubmit={save}>
          <div className="field grow"><label htmlFor="ma-address">Remitente autorizado</label>
            <input id="ma-address" type="text" inputMode="email" maxLength={200} autoComplete="off" autoCapitalize="none" spellCheck={false} value={address} onChange={(e) => setAddress(e.target.value)} aria-invalid={wrong || undefined} aria-describedby={wrong ? "ma-address-error" : "ma-address-help"} />
            {wrong ? <p className="error" id="ma-address-error" role="alert">Escribe una dirección completa, o @ y el dominio de la empresa.</p>
              : <p className="muted" id="ma-address-help">Una dirección, como ventas@empresa.pe, o @empresa.pe para todas las de esa empresa.</p>}</div>
          <button className="btn primary" disabled={saving}>Añadir remitente</button>
        </form>
      ) : null}
      {senders.length ? (
        <div className="card table-card"><div className="table-wrap"><table className="table">
          <caption className="sr">Remitentes autorizados</caption>
          <thead><tr><th scope="col">Remitente</th><th scope="col">Qué acepta</th><th scope="col"><span className="sr">Acciones</span></th></tr></thead>
          <tbody>
            {senders.map((s) => (
              <tr key={s.id}>
                <th scope="row" className="wide">{s.address}</th>
                <td data-label="Qué acepta">{s.address.startsWith("@") ? "Todas las direcciones de ese dominio" : "Solo esa dirección"}</td>
                <td>{boss ? <button type="button" className="btn small" onClick={() => void commit({ method: "DELETE", path: `/mailbox/senders/${s.id}`, message: `Ya no se aceptan correos de ${s.address}.` })}>Quitar<span className="sr"> {s.address}</span></button> : null}</td>
              </tr>
            ))}
          </tbody>
        </table></div></div>
      ) : <Empty>No hay remitentes. Sin ninguno en la lista, no se lee ningún correo.</Empty>}
      <p className="muted">Lo que llegue de cualquier otra dirección no se descarga ni se guarda. Quitar un remitente no borra los correos que ya entraron.</p>
    </>
  );
}

function Keep({ boss, days }: { boss: boolean; days: number }) {
  const [text, setText] = useState(days ? String(days) : "");
  const [tried, setTried] = useState(false);
  const [saving, setSaving] = useState(false);
  const value = Number(text);
  const valid = /^\d+$/.test(text.trim()) && value >= MIN_DAYS && value <= MAX_DAYS;
  const save = async (event: FormEvent) => {
    event.preventDefault();
    setTried(true);
    if (!valid) return document.getElementById("ma-days")?.focus();
    setSaving(true);
    await commit({ method: "PUT", path: "/mailbox/days", body: { days: value }, message: `Los correos recibidos se borran a los ${value} días.` });
    setSaving(false);
  };
  if (!boss) return <p>{days ? `Los correos recibidos se borran a los ${days} días.` : "Todavía no se ha elegido cuándo se borran los correos."}</p>;
  return (
    <form className="card toolbar" noValidate onSubmit={save}>
      <div className="field grow"><label htmlFor="ma-days">Días que se guarda un correo</label>
        <input id="ma-days" type="number" inputMode="numeric" min={MIN_DAYS} max={MAX_DAYS} value={text} onChange={(e) => setText(e.target.value)} aria-invalid={(tried && !valid) || undefined} aria-describedby={tried && !valid ? "ma-days-error" : "ma-days-help"} />
        {tried && !valid ? <p className="error" id="ma-days-error" role="alert">Escribe un número de {MIN_DAYS} a {MAX_DAYS}.</p>
          : <p className="muted" id="ma-days-help">Pasado el plazo se borra de este sistema, también si está pendiente. El pedido que salió de él se queda, y el original sigue en Outlook.</p>}</div>
      <button className="btn primary" disabled={saving || text === String(days)}>Guardar plazo</button>
    </form>
  );
}

/* ---------- Cuentas (RNF-03) ---------- */

function Accounts() {
  const { data, error } = useRemote<ApiAccount[]>("/users");
  const names = new Map(useRemote<ApiRoles>("/roles").data?.roles.map((r) => [r.code, r.name]));
  const { user } = useShell();
  const [editing, setEditing] = useState<ApiAccount | "new" | null>(null);
  return (
    <section className="stack">
      <div className="row"><button type="button" className="btn primary" onClick={() => setEditing("new")}>Crear cuenta</button></div>
      {error ? <Failed text={error} /> : null}
      {!data ? (error ? null : <Loading />) : (
        <div className="card table-card"><div className="table-wrap"><table className="table">
          <caption className="sr">Cuentas</caption>
          <thead><tr><th scope="col">Usuario</th><th scope="col">Nombre</th><th scope="col">Cargo</th><th scope="col">Estado</th><th scope="col"><span className="sr">Acciones</span></th></tr></thead>
          <tbody>
            {data.map((a) => (
              <tr key={a.id}>
                <th scope="row">{a.user}{a.user === user.user ? <small>Tu cuenta</small> : null}</th>
                <td data-label="Nombre">{a.name}</td>
                <td data-label="Cargo">{names.get(a.role) ?? a.role}</td>
                <td data-label="Estado"><Pill tone={a.active ? "ok" : "idle"} text={a.active ? "Activa" : "De baja"} />{a.second_factor ? <small>Con dos pasos</small> : null}</td>
                <td><button type="button" className="btn small" onClick={() => setEditing(a)}>Editar<span className="sr"> {a.user}</span></button></td>
              </tr>
            ))}
          </tbody>
        </table></div></div>
      )}
      <p className="muted">Dar de baja una cuenta cierra sus sesiones al momento. Lo que hizo sigue en el registro con su nombre.</p>
      {editing ? <AccountDialog roles={[...names]} item={editing === "new" ? null : editing} own={editing !== "new" && editing.user === user.user} onClose={() => setEditing(null)} /> : null}
    </section>
  );
}

/** Para quien olvidó la contraseña o perdió el teléfono. Quien administra no llega a saber la contraseña nueva. */
function Recovery({ item }: { item: ApiAccount }) {
  const [link, setLink] = useState("");
  const [error, setError] = useState("");
  const [busy, setBusy] = useState(false);
  const [twoStep, setTwoStep] = useState(item.second_factor);
  const create = async () => {
    setBusy(true);
    setError("");
    try {
      const { token } = await request<ApiPasswordLink>("POST", `/users/${item.id}/password-link`);
      setLink(`${location.origin}/acceso/clave#${token}`);
    } catch (problem) {
      setError(problem instanceof Error ? problem.message : "No se pudo crear el enlace.");
    }
    setBusy(false);
  };
  return (
    <div className="stack tight">
      <div className="row">
        <button type="button" className="btn small" disabled={busy} onClick={() => void create()}>{link ? "Crear otro enlace" : "Crear enlace de recuperación"}</button>
        {twoStep ? <button type="button" className="btn small" onClick={async () => { if (await commit({ method: "DELETE", path: `/users/${item.id}/second-factor`, message: `${item.user} ya entra solo con su contraseña.`, undoable: false })) setTwoStep(false); }}>Quitar los dos pasos</button> : null}
      </div>
      {error ? <p className="error" role="alert">{error}</p> : null}
      {link ? (
        <div className="field">
          <label htmlFor="ac-link">Enlace para {item.user}</label>
          <input id="ac-link" readOnly value={link} onFocus={(e) => e.target.select()} />
          <p className="hint">Sirve una vez y caduca en una hora. Dáselo solo a esa persona: quien lo tenga puede poner la contraseña.</p>
          <button type="button" className="btn small" onClick={() => void navigator.clipboard.writeText(link).then(() => notify("Enlace copiado."), () => notify("No se pudo copiar. Selecciona el enlace y cópialo."))}>Copiar el enlace</button>
        </div>
      ) : null}
    </div>
  );
}

function AccountDialog({ roles, item, own, onClose }: { roles: [string, string][]; item: ApiAccount | null; own: boolean; onClose: () => void }) {
  const [username, setUsername] = useState("");
  const [name, setName] = useState(item?.name ?? "");
  const [role, setRole] = useState(item?.role ?? "planificacion");
  const [active, setActive] = useState(item?.active ?? true);
  const [password, setPassword] = useState("");
  const [tried, setTried] = useState(false);
  const [saving, setSaving] = useState(false);
  const wrong: Record<string, string> = {
    "ac-user": item || /^[a-z0-9._-]{2,40}$/.test(username.trim().toLowerCase()) ? "" : "De 2 a 40 letras sin tilde, números, puntos o guiones, sin espacios.",
    "ac-name": name.trim() ? "" : "Escribe el nombre que se verá en el registro.",
    "ac-password": (item && !password) || password.length >= MIN_PASSWORD ? "" : `Usa ${MIN_PASSWORD} caracteres o más.`,
  };
  const invalid = (id: string) => (tried && wrong[id] ? { "aria-invalid": true, "aria-describedby": `${id}-error` } : {});
  const problem = (id: string) => (tried && wrong[id] ? <p className="error" id={`${id}-error`} role="alert">{wrong[id]}</p> : null);
  return (
    <Modal title={item ? `Cuenta ${item.user}` : "Crear cuenta"} onClose={onClose}>
      {(close) => {
        const save = async (event: FormEvent) => {
          event.preventDefault();
          setTried(true);
          const first = Object.keys(wrong).find((id) => wrong[id]);
          if (first) return document.getElementById(first)?.focus();
          setSaving(true);
          const user = username.trim().toLowerCase();
          const saved = await commit(item
            ? { method: "PUT", path: `/users/${item.id}`, body: { name: name.trim(), role, active, password: password || null }, message: `Cuenta ${item.user} guardada.`, undoable: false }
            : { path: "/users", body: { user, name: name.trim(), role, password }, message: `Cuenta ${user} creada.`, undoable: false });
          setSaving(false);
          if (saved) close();
        };
        return (
          <form className="stack" noValidate autoComplete="off" onSubmit={save}>
            {item ? null : <div className="field"><label htmlFor="ac-user">Usuario</label><input id="ac-user" data-focus maxLength={40} autoComplete="off" autoCapitalize="none" spellCheck={false} value={username} onChange={(e) => setUsername(e.target.value)} {...invalid("ac-user")} />{problem("ac-user")}</div>}
            <div className="field"><label htmlFor="ac-name">Nombre</label><input id="ac-name" data-focus={item ? true : undefined} maxLength={80} autoComplete="off" value={name} onChange={(e) => setName(e.target.value)} {...invalid("ac-name")} />{problem("ac-name")}</div>
            {own ? <p className="muted">Tu cargo y tu baja los decide otra persona que administre las cuentas. Tu contraseña se cambia desde tu nombre, arriba a la derecha.</p> : (
              <>
                <div className="field"><label htmlFor="ac-role">Cargo</label><select id="ac-role" value={role} onChange={(e) => setRole(e.target.value)}>{roles.map(([id, label]) => <option key={id} value={id}>{label}</option>)}</select></div>
                <div className="field"><label htmlFor="ac-password">{item ? "Contraseña nueva (vacía deja la que tiene)" : "Contraseña"}</label><input id="ac-password" type="password" maxLength={200} autoComplete="new-password" value={password} onChange={(e) => setPassword(e.target.value)} {...invalid("ac-password")} />{problem("ac-password")}</div>
                {item?.active ? <Recovery item={item} /> : null}
                {item ? <label className="check"><input type="checkbox" checked={active} onChange={(e) => setActive(e.target.checked)} />Puede entrar al sistema</label> : null}
              </>
            )}
            <div className="row end"><button type="button" className="btn" onClick={close}>Cancelar</button><button className="btn primary" disabled={saving}>{item ? "Guardar cuenta" : "Crear la cuenta"}</button></div>
          </form>
        );
      }}
    </Modal>
  );
}

/* ---------- Qué puede hacer cada cargo (RNF-03) ---------- */

function Permissions() {
  const { data, error } = useRemote<ApiRoles>("/roles");
  const { user } = useShell();
  const [chosen, setChosen] = useState("");
  if (!data) return error ? <Failed text={error} /> : <Loading />;
  const role = data.roles.find((r) => r.code === chosen) ?? data.roles[0];
  return (
    <section className="stack">
      <div className="toolbar card"><div className="field"><label htmlFor="pe-role">Cargo</label>
        <select id="pe-role" value={role.code} onChange={(e) => setChosen(e.target.value)}>{data.roles.map((r) => <option key={r.code} value={r.code}>{r.name}</option>)}</select></div></div>
      <Grants key={`${role.code}|${role.permissions}|${role.second_factor}`} role={role} all={data.permissions} own={role.code === user.role} />
    </section>
  );
}

function Grants({ role, all, own }: { role: ApiRoles["roles"][number]; all: ApiRoles["permissions"]; own: boolean }) {
  const [on, setOn] = useState<ReadonlySet<string>>(new Set(role.permissions));
  const [twoStep, setTwoStep] = useState(role.second_factor);
  const [saving, setSaving] = useState(false);
  const areas = [...new Set(all.map((p) => p.area))];
  const viewOf = (code: string) => { const view = `${code.split(".")[0]}.ver`; return view !== code && all.some((p) => p.code === view) ? view : null; };
  const toggle = (code: string) => {
    const next = new Set(on);
    if (next.delete(code)) {
      /* Sin poder ver un área tampoco se puede trabajar en ella. */
      for (const p of all) if (viewOf(p.code) === code) next.delete(p.code);
    } else {
      next.add(code);
      const view = viewOf(code);
      if (view) next.add(view);
    }
    setOn(next);
  };
  const dirty = twoStep !== role.second_factor || on.size !== role.permissions.length || role.permissions.some((p) => !on.has(p));
  const save = async (event: FormEvent) => {
    event.preventDefault();
    setSaving(true);
    await commit({ method: "PUT", path: `/roles/${role.code}/permissions`, body: { permissions: [...on], second_factor: twoStep }, message: `${role.name}: permisos guardados.`, undoable: false });
    setSaving(false);
  };
  return (
    <form className="stack" onSubmit={save}>
      <div className="grants">
        {areas.map((area) => (
          <fieldset key={area} className="card">
            <legend>{area}</legend>
            {all.filter((p) => p.area === area).map((p) => {
              const locked = own && p.code === "cuentas.editar";
              return <label key={p.code} className="check"><input type="checkbox" checked={on.has(p.code)} disabled={locked} onChange={() => toggle(p.code)} />{p.label}</label>;
            })}
          </fieldset>
        ))}
        <fieldset className="card">
          <legend>Seguridad</legend>
          <label className="check"><input type="checkbox" checked={twoStep} onChange={() => setTwoStep(!twoStep)} />Pedir la verificación en dos pasos</label>
          <p className="muted">Quien tenga este cargo no podrá usar el sistema hasta configurarla en su teléfono.</p>
        </fieldset>
      </div>
      {own ? <p className="muted">Es tu propio cargo: no puedes quitarte la administración de las cuentas.</p> : null}
      <div className="row end"><button className="btn primary" disabled={saving || !dirty}>Guardar los permisos de {role.name}</button></div>
      <p className="muted">Vale desde el momento en que lo guardas. Quien ya esté dentro ve su menú nuevo al recargar.</p>
    </form>
  );
}
