"use client";

import { useRouter } from "next/navigation";
import { useEffect, useMemo, useRef, useState } from "react";

import { toFit, type ApiMail, type ApiReady, type BreakdownInput } from "@/lib/api";
import { DAYS, dayLabel, isoLabel, NOW } from "@/lib/calendar";
import { hours, plural } from "@/lib/format";
import { checkRows, parseRows, type Problem } from "@/lib/paste";
import { finishDay, type Status } from "@/lib/plan";
import { areaOf, AREAS, FAMILIES } from "@/lib/reference";
import { isSupervisor } from "@/lib/roles";
import type { FamilyId, Priority } from "@/lib/types";

import { Icon } from "../icon";
import { useShell } from "../shell";
import { commit, notify, usePlan, usePreview, useRemote } from "../store";
import { Bar, Empty, Notice, PageHead, Pill } from "../ui";

type LineForm = { key: number; opp: string; product: string; qty: string; family: FamilyId | "" };
const emptyLine = (key: number): LineForm => ({ key, opp: "", product: "", qty: "", family: "fibra" });
const emptyHead = { id: "", quote: "", customer: "", priority: "normal" as Priority, commercial: "", planned: "" };

const SAMPLE_TEXT = [
  "O.P.P.\tProducto\tCantidad\tÁrea\tActividad\tMinutos\tTipo",
  "OPP-0214\tSeñal en fibra 60 × 60 cm\t30\tIMPRESIÓN\tImpresión\t24\tlote",
  "\tSeñal en fibra 60 × 60 cm\t30\tENSAMBLE\tCorte de lámina\t2\tunidad",
  "OPP-0214\tSeñal en fibra 60 × 60 cm\t30\tENSAMBLE\tPegado y perfilado\t8\tunidad",
  "OPP-0214\tSeñal en fibra 60 × 60 cm\t30\tGENERALES\tEmbalaje\t3\tunidad",
  "OPP-0215\tPoste metálico 3 m\t10\tCARP_METALICA\tCorte y perforado\t20\tunidad",
  "OPP-0215\tPoste metálico 3 m\t12\tCARP_METALICA\tSoldadura de base\t25\tunidad",
  "OPP-0215\tPoste metálico 3 m\t10\tPINTURA 2\tAnticorrosivo\t15\tunidad",
  "OPP-0215\tPoste metálico 3 m\t10\tPINTURA\tBase y franjas\t40\tunidad",
].join("\n");

type Origin = { id: number; sender: string; ai: boolean };
type Draft = { user: string; head: typeof emptyHead; lines: LineForm[]; text: string; mail: Origin | null };
/** Lo escrito sin guardar sobrevive a cambiar de pantalla; se pierde al recargar. */
const draft: { current: Draft | null } = { current: null };
/** El formulario que está en pantalla, si hay: «Deshacer» puede pulsarse desde otra. */
const shown: { current: ((saved: Draft) => void) | null } = { current: null };
const undoTo = (saved: Draft) => { draft.current = saved; shown.current?.(saved); };
/** Deja en el formulario lo que se leyó de un correo. La familia no viene en él: la elige una persona. */
export function openMail(user: string, { id, sender, read_with, draft: read }: ApiMail) {
  const before = draft.current?.user === user && draft.current.mail?.id !== id ? draft.current : null;
  draft.current = {
    user, mail: { id, sender, ai: read_with === "ia" }, text: read?.breakdown ?? "",
    head: { ...emptyHead, id: read?.number ?? "", quote: read?.quote ?? "", customer: read?.customer ?? "", commercial: read?.commercial ?? "", planned: read?.planned ?? "" },
    lines: read?.lines?.length ? read.lines.map((l, key) => ({ key, opp: l.code ?? "", product: l.product, qty: l.quantity, family: "" })) : [{ ...emptyLine(0), family: "" }],
  };
  if (before) notify("El correo reemplazó lo que habías escrito.", () => undoTo(before));
}
const nextId = (ids: string[], prefix: string) => {
  const last = Math.max(0, ...ids.map((id) => Number(id.match(/\d+$/)?.[0] ?? 0)));
  return (step: number) => `${prefix}-${String(last + step).padStart(4, "0")}`;
};

/** Fecha de aquí a unos días, para que el ejemplo nunca nazca vencido. */
const inDays = (days: number) => new Date(Date.parse(DAYS[NOW.day].iso) + days * 86_400_000).toISOString().slice(0, 10);

const COLUMN: Partial<Record<Problem["field"], number>> = { opp: 0, qty: 2, area: 3 };

export function OrderForm() {
  const plan = usePlan();
  const router = useRouter();
  const { user } = useShell();
  const form = useRef<HTMLFormElement>(null);
  /* Otra persona que entre en esta pestaña no hereda lo que se dejó a medias. */
  const [saved] = useState(() => (draft.current?.user === user.user ? draft.current : null));
  const [head, setHead] = useState(saved?.head ?? emptyHead);
  const [lines, setLines] = useState(saved?.lines ?? [emptyLine(0)]);
  const [text, setText] = useState(saved?.text ?? "");
  const [mail, setMail] = useState(saved?.mail ?? null);
  const [tried, setTried] = useState(false);

  const today = DAYS[NOW.day].iso;
  const set = (patch: Partial<typeof emptyHead>) => setHead({ ...head, ...patch });
  const setLine = (key: number, patch: Partial<LineForm>) => setLines(lines.map((l) => (l.key === key ? { ...l, ...patch } : l)));

  const errors: Record<string, string> = {};
  if (!head.id.trim()) errors.id = "Escribe el número del pedido de venta.";
  else if (plan.orders.some((o) => o.id === head.id.trim())) errors.id = `${head.id.trim()} ya está registrado.`;
  if (!head.commercial) errors.commercial = "Elige la fecha que figura en el pedido.";
  else if (head.commercial < today) errors.commercial = "La fecha ya pasó.";
  if (head.planned && head.planned < today) errors.planned = "La fecha ya pasó.";
  lines.forEach((line, i) => {
    const opp = line.opp.trim();
    if (!opp) errors[`opp-${line.key}`] = "Escribe la O.P.P.";
    else if (plan.opps.some((o) => o.id === opp)) errors[`opp-${line.key}`] = `${opp} ya existe en otro pedido.`;
    else if (lines.some((l, j) => j < i && l.opp.trim() === opp)) errors[`opp-${line.key}`] = `${opp} está repetida.`;
    if (!line.product.trim()) errors[`product-${line.key}`] = "Escribe el producto.";
    if (!/^[1-9]\d{0,5}$/.test(line.qty)) errors[`qty-${line.key}`] = "Escribe un número entero mayor que cero.";
    if (!line.family) errors[`family-${line.key}`] = "Elige la familia.";
  });

  const known = useMemo(() => lines.map((l) => ({ opp: l.opp.trim(), product: l.product, qty: Number(l.qty) })), [lines]);
  const rows = useMemo(() => checkRows(parseRows(text), known), [text, known]);
  const bad = rows.filter((r) => r.problems.length);
  const missing = known.filter((l) => l.opp && !rows.some((r) => r.row.opp === l.opp));

  /* El reparto lo calcula el servidor con las líneas completas y las filas correctas. */
  const draftOrder = ((): BreakdownInput | null => {
    const ready = lines.filter((l) => l.opp.trim() && l.product.trim() && !errors[`opp-${l.key}`] && !errors[`qty-${l.key}`] && l.family);
    const activities = rows.filter((r) => !r.problems.length && ready.some((l) => l.opp.trim() === r.row.opp)).map(({ row, area }) => ({
      row: row.line, line: row.opp, quantity: Number(row.qty), area: area!, name: row.name, minutes: Number(row.minutes),
      kind: /^lote$/i.test(row.kind) ? "por_lote" as const : "por_unidad" as const,
    }));
    if (!activities.length) return null;
    return { lines: ready.map((l) => ({ code: l.opp.trim(), product: l.product.trim(), quantity: Number(l.qty), family: l.family as FamilyId })), activities };
  })();
  const preview = usePreview("/orders/preview", draftOrder, (api) => toFit(api, DAYS));
  const { tasks: placed, unplaced } = preview.data ?? { tasks: [], unplaced: 0 };
  const fit = { tasks: placed, unplaced, total: placed.reduce((n, t) => n + t.minutes, 0) + unplaced };
  const areaLoads = AREAS.map((a) => ({ a, minutes: fit.tasks.filter((t) => t.area === a.id).reduce((n, t) => n + t.minutes, 0) }))
    .filter((x) => x.minutes).sort((a, b) => b.minutes - a.minutes);

  const applyFix = (line: number, problem: Problem) => {
    const raw = text.split(/\r?\n/);
    const cells = raw[line - 1].split("\t");
    cells[COLUMN[problem.field]!] = problem.fix!;
    raw[line - 1] = cells.join("\t");
    setText(raw.join("\n"));
  };

  const dirty = Boolean(mail || text || Object.entries(head).some(([k, v]) => v !== emptyHead[k as keyof typeof emptyHead]) || lines.length > 1 || lines[0].opp || lines[0].product || lines[0].qty);
  useEffect(() => { draft.current = dirty ? { user: user.user, head, lines, text, mail } : null; }, [dirty, head, lines, text, mail, user.user]);
  const restore = (saved: Draft) => { setHead(saved.head); setLines(saved.lines); setText(saved.text); setMail(saved.mail); };
  useEffect(() => {
    shown.current = (saved) => { setHead(saved.head); setLines(saved.lines); setText(saved.text); setMail(saved.mail); };
    return () => { shown.current = null; };
  }, []);
  const clear = () => {
    const before = { user: user.user, head, lines, text, mail };
    restore({ user: user.user, head: emptyHead, lines: [emptyLine(0)], text: "", mail: null });
    setTried(false);
    notify("Formulario vacío.", () => undoTo(before));
  };

  /* Ventas ya acordó cliente, productos y cantidades; aquí falta la O.P.P., la familia y las fechas. */
  const ready = (useRemote<ApiReady[]>("/sales/ready").data ?? []).filter((q) => q.number !== head.quote.trim());
  const fillQuote = (quote: ApiReady) => {
    const before = { user: user.user, head, lines, text, mail };
    restore({
      user: user.user, text: "", mail: null, head: { ...emptyHead, id: head.id, quote: quote.number, customer: quote.customer },
      lines: quote.lines.map((l, key) => ({ key, opp: "", product: l.product, qty: String(l.quantity), family: "" })),
    });
    setTried(false);
    if (dirty) notify(`${quote.number} reemplazó lo que habías escrito.`, () => undoTo(before));
  };

  const fillSample = () => {
    const before = { user: user.user, head, lines, text, mail };
    const opp = nextId(plan.opps.map((o) => o.id), "OPP");
    setHead({ id: nextId(plan.orders.map((o) => o.id), "PV")(1), quote: "COT-1192", customer: "Cliente inventado", priority: "normal", commercial: inDays(10), planned: inDays(8) });
    setLines([
      { key: 0, opp: opp(1), product: "Señal en fibra 60 × 60 cm", qty: "30", family: "fibra" },
      { key: 1, opp: opp(2), product: "Poste metálico 3 m", qty: "10", family: "poste" },
    ]);
    setText(SAMPLE_TEXT.replace(/OPP-021[45]/g, (id) => opp(id === "OPP-0214" ? 1 : 2)));
    setMail(null);
    setTried(false);
    if (dirty) notify("El ejemplo reemplazó lo que habías escrito.", () => undoTo(before));
  };

  const blocked = Object.keys(errors).length > 0 || bad.length > 0 || !rows.length || missing.length > 0 || fit.unplaced > 0;
  const left = Object.keys(errors).length;
  const pendingText = !dirty ? "Completa los datos, las líneas y el desglose."
    : !blocked ? (preview.pending ? "Calculando si entra en el programa." : preview.error ? "No se pudo comprobar si entra en el programa." : "Todo listo para programar.")
    : left || bad.length ? `Falta: ${[left ? `${plural(left, "dato")} por corregir` : "", bad.length ? `${plural(bad.length, "fila")} con error` : ""].filter(Boolean).join(" y ")}.`
    : !rows.length ? "Falta pegar el desglose de actividades."
    : missing.length ? `Falta el desglose de ${missing.map((l) => l.opp).join(", ")}.`
    : "No todo entra en las semanas programables.";
  const [saving, setSaving] = useState(false);
  const submit = async () => {
    if (saving) return;
    if (blocked) {
      setTried(true);
      requestAnimationFrame(() => {
        const first = form.current?.querySelector<HTMLElement>("[aria-invalid=true]") ?? form.current?.querySelector<HTMLElement>("#breakdown");
        first?.focus();
      });
      return;
    }
    const id = head.id.trim();
    setSaving(true);
    const done = await commit({
      path: "/orders", message: `${id} guardado y programado.`,
      body: { ...draftOrder, number: id, quote: head.quote.trim(), customer: head.customer.trim(), priority: head.priority, commercial: head.commercial, planned: head.planned || null, mail: mail?.id ?? null },
    });
    setSaving(false);
    if (!done) return;
    draft.current = null;
    router.push(`/sistema/programa?pedido=${encodeURIComponent(id)}`);
  };

  const field = (name: string) => ({
    id: name,
    "aria-invalid": tried && errors[name] ? true : undefined,
    "aria-describedby": tried && errors[name] ? `${name}-error` : undefined,
  });
  const error = (name: string) => (tried && errors[name] ? <p className="error" id={`${name}-error`}>{errors[name]}</p> : null);

  return (
    <form ref={form} className="stack wide-gap" noValidate onSubmit={(e) => { e.preventDefault(); void submit(); }}>
      <PageHead icon="order" title="Registro de pedido" actions={<>
        {dirty ? <button type="button" className="btn quiet" onClick={clear}>Vaciar</button> : null}
        <button type="button" className="btn" onClick={fillSample}>Llenar con un ejemplo</button>
      </>}>Una O.P.P. por cada línea del pedido de venta</PageHead>

      {ready.length ? (
        <Notice tone="warn" title={plural(ready.length, "cotización aceptada espera", "cotizaciones aceptadas esperan") + " su pedido"}>
          <ul>
            {ready.map((q) => (
              <li key={q.number} className="row">
                <span><b>{q.number}</b>, {q.customer}. {q.lines.map((l) => `${l.quantity} ${l.product}`).join(", ")}.{q.delivery_days ? ` Se ofreció en ${q.delivery_days} días de trabajo.` : ""}</span>
                <button type="button" className="btn small" onClick={() => fillQuote(q)}>Usar {q.number}</button>
              </li>
            ))}
          </ul>
        </Notice>
      ) : null}
      {mail ? (
        <Notice tone="idle" title={`Borrador del correo de ${mail.sender}`}>
          <p>{mail.ai ? "Lo leyó la IA de prueba y puede equivocarse. " : ""}Compáralo con el correo y completa la familia y lo que falte. No se guarda nada hasta que pulses «Guardar y programar».</p>
        </Notice>
      ) : null}
      {tried && blocked ? (
        <Notice tone="bad" live title="Falta corregir algo antes de guardar">
          <ul>
            {Object.keys(errors).length ? <li>{plural(Object.keys(errors).length, "dato")} del pedido o de sus líneas.</li> : null}
            {bad.length ? <li>{plural(bad.length, "fila")} del desglose con error.</li> : null}
            {!rows.length ? <li>Falta pegar el desglose de actividades.</li> : missing.map((l) => <li key={l.opp}>{l.opp} no tiene actividades en el desglose.</li>)}
            {fit.unplaced > 0 ? <li>{hours(fit.unplaced)} no entran en las semanas programables.</li> : null}
          </ul>
        </Notice>
      ) : null}

      <section className="card">
        <h2>Datos del pedido</h2>
        <div className="form-grid six">
          <div className="field"><label htmlFor="id">Pedido de venta</label><input {...field("id")} value={head.id} onChange={(e) => set({ id: e.target.value })} placeholder="PV-0415" autoComplete="off" />{error("id")}</div>
          <div className="field"><label htmlFor="commercial">Fecha comercial</label><input type="date" min={today} {...field("commercial")} value={head.commercial} onChange={(e) => set({ commercial: e.target.value })} />{error("commercial")}</div>
          <div className="field"><label htmlFor="planned">Fecha planeada (opcional)</label><input type="date" min={today} {...field("planned")} value={head.planned} onChange={(e) => set({ planned: e.target.value })} />{error("planned")}</div>
          <div className="field"><label htmlFor="priority">Prioridad</label><select id="priority" disabled={!isSupervisor(user)} aria-describedby={isSupervisor(user) ? undefined : "priority-hint"} value={head.priority} onChange={(e) => set({ priority: e.target.value as Priority })}><option value="normal">Normal</option><option value="alta">Alta</option></select>{isSupervisor(user) ? null : <p className="hint" id="priority-hint">La fija supervisión.</p>}</div>
          <div className="field"><label htmlFor="quote">Cotización (opcional)</label><input id="quote" value={head.quote} onChange={(e) => set({ quote: e.target.value })} autoComplete="off" /></div>
          <div className="field"><label htmlFor="customer">Cliente (opcional)</label><input id="customer" value={head.customer} onChange={(e) => set({ customer: e.target.value })} autoComplete="off" /></div>
        </div>
      </section>

      <section className="card">
        <h2>Líneas del pedido</h2>
        <p className="muted">La O.P.P. la escribe planificación. La última registrada es {plan.opps.map((o) => o.id).toSorted().at(-1)}.</p>
        <ol className="lines">
          {lines.map((line, i) => (
            <li key={line.key}>
              <span className="line-n">{i + 1}</span>
              <div className="field"><label htmlFor={`opp-${line.key}`}>O.P.P.</label><input {...field(`opp-${line.key}`)} value={line.opp} onChange={(e) => setLine(line.key, { opp: e.target.value })} autoComplete="off" />{error(`opp-${line.key}`)}</div>
              <div className="field grow"><label htmlFor={`product-${line.key}`}>Producto</label><input {...field(`product-${line.key}`)} value={line.product} onChange={(e) => setLine(line.key, { product: e.target.value })} autoComplete="off" />{error(`product-${line.key}`)}</div>
              <div className="field"><label htmlFor={`qty-${line.key}`}>Cantidad</label><input {...field(`qty-${line.key}`)} inputMode="numeric" value={line.qty} onChange={(e) => setLine(line.key, { qty: e.target.value })} autoComplete="off" />{error(`qty-${line.key}`)}</div>
              <div className="field"><label htmlFor={`family-${line.key}`}>Familia</label><select {...field(`family-${line.key}`)} value={line.family} onChange={(e) => setLine(line.key, { family: e.target.value as FamilyId })}>{line.family ? null : <option value="">Elige la familia</option>}{Object.entries(FAMILIES).map(([id, f]) => <option key={id} value={id}>{f.name}</option>)}</select>{error(`family-${line.key}`)}</div>
              <button type="button" className="icon-btn" aria-label={`Quitar la línea ${i + 1}`} disabled={lines.length === 1} onClick={() => setLines(lines.filter((l) => l.key !== line.key))}><Icon name="trash" /></button>
            </li>
          ))}
        </ol>
        <button type="button" className="btn" onClick={() => setLines([...lines, emptyLine(Math.max(...lines.map((l) => l.key)) + 1)])}><Icon name="plus" />Añadir línea</button>
      </section>

      <div className="split-2">
        <section className="card">
          <h2>Desglose de actividades</h2>
          <div className="field">
            <label htmlFor="breakdown">Pega aquí las filas desde Excel</label>
            <p className="hint" id="breakdown-hint">Siete columnas, en este orden: O.P.P., producto, cantidad, área, actividad, minutos de una persona y tipo (unidad o lote).</p>
            <textarea id="breakdown" rows={7} wrap="off" spellCheck={false} aria-describedby="breakdown-hint" value={text} onChange={(e) => setText(e.target.value)} />
          </div>
          {rows.length ? (
            <>
              <p className="row" role="status">
                <Pill tone="ok" text={`${rows.length - bad.length} correctas`} />{bad.length ? <Pill tone="bad" text={`${bad.length} con error`} /> : null}
              </p>
              <div className="table-wrap">
                <table className="table dense">
                  <thead><tr><th scope="col">Fila</th><th scope="col">O.P.P.</th><th scope="col" className="num">Cant.</th><th scope="col">Área</th><th scope="col">Actividad</th><th scope="col" className="num">Min</th><th scope="col">Tipo</th></tr></thead>
                  <tbody>
                    {rows.map(({ row, problems, area }) => {
                      const wrong = (name: Problem["field"]) => (problems.some((p) => p.field === name) ? "wrong" : undefined);
                      return (
                        <tr key={row.line} className={problems.length ? "row-bad" : undefined}>
                          <th scope="row">{row.line}</th>
                          <td data-label="O.P.P." className={wrong("opp")}>{row.opp || "Vacía"}</td>
                          <td data-label="Cantidad" className={`num ${wrong("qty") ?? ""}`}>{row.qty || "Vacía"}</td>
                          <td data-label="Área" className={wrong("area")}>{area ? areaOf(area).name : row.area || "Vacía"}</td>
                          <td data-label="Actividad" className={wrong("name")}>
                            {row.name || "Vacía"}
                            {problems.map((p) => (
                              <span className="problem" key={p.field}>{p.text}
                                {p.fix && COLUMN[p.field] !== undefined ? <button type="button" className="btn small" onClick={() => applyFix(row.line, p)}>Usar {p.fix}<span className="sr"> en la fila {row.line}</span></button> : null}
                              </span>
                            ))}
                          </td>
                          <td data-label="Minutos" className={`num ${wrong("minutes") ?? ""}`}>{row.minutes || "Vacío"}</td>
                          <td data-label="Tipo" className={wrong("kind")}>{row.kind.toLowerCase() || "Vacío"}</td>
                        </tr>
                      );
                    })}
                  </tbody>
                </table>
              </div>
            </>
          ) : <Empty>Al pegar, cada fila se revisa aquí y se señala cuál tiene un error.</Empty>}
        </section>

        <section className="card">
          <h2>Cómo quedaría</h2>
          {preview.error ? <Notice tone="bad" live><p>{preview.error}</p></Notice> : null}
          {fit.tasks.length ? (
            <div className="stack result" aria-busy={preview.pending}>
              <ul className="area-bars">
                {areaLoads.map(({ a, minutes }) => <li key={a.id}><span>{a.name}</span><Bar value={minutes / areaLoads[0].minutes} /><span className="num">{hours(minutes)}</span></li>)}
              </ul>
              <p>Suma <b>{hours(fit.total)}</b> de trabajo. Usa los huecos libres desde el próximo día de trabajo y no mueve ningún otro pedido.</p>
              <ul className="due">
                {known.filter((l) => fit.tasks.some((t) => t.opp === l.opp)).map((l) => {
                  const finish = finishDay(fit.tasks, l.opp)!;
                  const status: Status = !head.commercial ? { tone: "idle", text: "Falta la fecha" } : DAYS[finish].iso > head.commercial ? { tone: "bad", text: "No llega a su fecha" } : { tone: "ok", text: "A tiempo" };
                  return <li key={l.opp} className="due-row"><span><b>{l.opp}</b><small>Termina el {dayLabel(finish)}{head.commercial ? `, fecha comercial ${isoLabel(head.commercial)}` : ""}</small></span><Pill {...status} /></li>;
                })}
              </ul>
              {bad.length ? <p className="muted">Solo cuenta las filas correctas.</p> : null}
            </div>
          ) : <Empty>Con el desglose pegado verás qué áreas ocupa y qué día termina cada O.P.P.</Empty>}
        </section>
      </div>

      <div className="confirm-bar">
        <p>{saving ? "Guardando el pedido." : pendingText}</p>
        <button className="btn primary" disabled={saving}>{saving ? "Guardando" : "Guardar y programar"}</button>
      </div>
    </form>
  );
}
