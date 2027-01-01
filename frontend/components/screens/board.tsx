"use client";

import { useState, useSyncExternalStore, useRef, useCallback, type CSSProperties } from "react";

import { clockAt, DAYS, dayLabel, hhmm, inThisWeek, NOW, weekDays, workedUntil } from "@/lib/calendar";
import { hours, index, parseMinutes, percent, plural } from "@/lib/format";
import { earned, finishDay, loadOf, openWait, oppStatus, overdue, pctOf, score, spiStatus, tasksIn, weekScore, worst } from "@/lib/plan";
import { areaOf, AREAS, reasonId, SETTINGS, WAIT_REASONS } from "@/lib/reference";
import { can } from "@/lib/roles";
import type { Against, AreaId, Measure, Task } from "@/lib/types";

import { Icon } from "../icon";
import { useShell } from "../shell";
import { commit, usePlan } from "../store";
import { Bar, Empty, loadText, loadTone, Modal, PageHead, Pill, Segmented, Swatch } from "../ui";

export function Board() {
  const plan = usePlan();
  const [against, setAgainst] = useState<Against>(SETTINGS.against);
  const [measure, setMeasure] = useState<Measure>(SETTINGS.measure);
  const [sort, setSort] = useState<"spi" | "fin">("spi");
  const [open, setOpen] = useState<string | null>(null);
  const [cell, setCell] = useState<{ area: AreaId; day: number } | null>(null);
  const [list, setList] = useState<"atrasadas" | "hoy">("atrasadas");
  const { openOpp, user } = useShell();
  const edits = can(user, "produccion.editar");

  const week = weekScore(plan, against, measure);
  const days = weekDays(0);
  const late = overdue(plan);
  const today = plan.tasks.filter((t) => t.day === NOW.day);
  const orders = plan.orders.map((order) => {
    const opps = plan.opps.filter((o) => o.order === order.id);
    const ids = new Set(opps.map((o) => o.id));
    return {
      order, opps, score: score(plan, (t) => ids.has(t.opp), against, measure),
      status: worst(opps.map((o) => oppStatus(plan, o))),
      finish: Math.max(...opps.map((o) => finishDay(plan.tasks, o.id) ?? 0)),
    };
  }).toSorted((a, b) => (a.score.done === 1 ? 1 : 0) - (b.score.done === 1 ? 1 : 0) || (sort === "spi" ? (a.score.spi ?? 9) - (b.score.spi ?? 9) : a.finish - b.finish));
  const rows = list === "atrasadas" ? late.map((o) => o.task) : today;

  return (
    <>
      <PageHead icon="progress" title="Tablero de avance" actions={edits ? <a className="btn primary" href="#registro">Registrar avance</a> : null}>Corte: {DAYS[NOW.day].name.toLowerCase()} {DAYS[NOW.day].date} a las {hhmm(NOW.clock)}</PageHead>
      <div className="toolbar card">
        <div className="field"><label htmlFor="b-against">Comparar con</label><select id="b-against" value={against} onChange={(e) => setAgainst(e.target.value as Against)}><option value="original">El plan original</option><option value="vigente">El plan vigente</option></select></div>
        <div className="field"><label htmlFor="b-measure">Medir con</label><select id="b-measure" value={measure} onChange={(e) => setMeasure(e.target.value as Measure)}><option value="avance">El avance anotado</option><option value="minutos">Los minutos reales</option></select></div>
        <p className="muted">Cuál de cada par vale está por acordar con la persona cliente.</p>
      </div>

      <dl className="figures four">
        <div className="main"><dt><Icon name="target" />Cumplimiento del plan</dt><dd className="pair"><span className="value">{week.spi === null ? "Sin datos" : index(week.spi)}</span><Pill {...spiStatus(week.spi)} /></dd><dd>1 es ir al día; menos, ir atrasado</dd></div>
        <div><dt><Icon name="done" />Trabajo hecho</dt><dd className="value">{percent(week.done)}</dd><dd>Tocaba el {percent(week.due)} de {hours(week.total)}</dd></div>
        <div><dt><Icon name="clock" />Diferencia con el plan</dt><dd className="value">{week.earned >= week.planned ? "+" : "−"}{hours(Math.abs(week.earned - week.planned))}</dd><dd>{hours(week.earned)} hechas de {hours(week.planned)}</dd></div>
        <div><dt><Icon name="hourglass" />Actividades atrasadas</dt><dd className={`value${late.length ? " bad-text" : ""}`}>{late.length}</dd><dd>{late.length ? "Debían haber terminado" : "Todo al día"}</dd></div>
      </dl>

      <section className="card">
        <h2>Planificado y hecho, acumulado</h2>
        <Curve against={against} measure={measure} />
      </section>

      <div className="split-2 even">
        <section className="card">
          <div className="card-head"><h2>Avance por pedido</h2><Segmented label="Ordenar" value={sort} onChange={setSort} options={[{ value: "spi", label: "Peor primero" }, { value: "fin", label: "Por fecha" }]} /></div>
          <p className="legend"><span><i className="key-fill" />Hecho</span><span><i className="key-mark" />Lo que tocaba</span></p>
          <ul className="orders">
            {orders.map(({ order, opps, score: s, status, finish }) => (
              <li key={order.id}>
                <button type="button" aria-expanded={open === order.id} onClick={() => setOpen(open === order.id ? null : order.id)}>
                  <Icon name="right" />
                  <span className="order-name"><b><Swatch color={order.color} />{order.id}</b><small>{s.done === 1 ? "Terminado" : `Termina el ${dayLabel(finish)}`}</small></span>
                  <span className="order-bar"><Bar value={s.done} mark={s.due} tone={s.done === 1 ? "ok" : spiStatus(s.spi).tone} /><small>{percent(s.done)} hecho, tocaba {percent(s.due)}</small></span>
                  <Pill {...status} />
                </button>
                {open === order.id ? (
                  <ul>
                    {opps.map((o) => {
                      const own = score(plan, (t) => t.opp === o.id, against, measure);
                      return <li key={o.id}><button type="button" className="link" onClick={() => openOpp(o.id)}>{o.id}</button><span>{o.product}<small>{percent(own.done)} hecho, tocaba {percent(own.due)}</small></span><Pill {...oppStatus(plan, o)} /></li>;
                    })}
                  </ul>
                ) : null}
              </li>
            ))}
          </ul>
        </section>

        <section className="card">
          <div className="card-head"><h2>Carga por área</h2></div>
          <p className="legend"><span><i className="heat ok" />Hasta 85 %</span><span><i className="heat warn" />Hasta el tope</span><span><i className="heat bad" />No alcanza</span></p>
          <div className="table-scroll" tabIndex={0} role="region" aria-label="Carga por área y día">
            <table className="heatmap">
              <thead><tr><th scope="col">Área</th>{days.map((d) => <th scope="col" key={d.id}>{d.short}<small>{d.id === NOW.day ? "Hoy" : d.date}</small></th>)}</tr></thead>
              <tbody>
                {AREAS.map((a) => (
                  <tr key={a.id}><th scope="row">{a.name}</th>
                    {days.map((d) => {
                      const load = loadOf(plan, a.id, d.id);
                      return <td key={d.id}>{load.load ? <button type="button" className={`heat ${loadTone(load)}`} style={{ "--load": load.ratio } as CSSProperties} onClick={() => setCell({ area: a.id, day: d.id })} aria-label={`${a.name}, ${dayLabel(d.id)}: ${loadText(load)}. Ver actividades`}>{loadText(load)}</button> : <span className="heat none">Libre</span>}</td>;
                    })}</tr>
                ))}
              </tbody>
            </table>
          </div>
        </section>
      </div>

      {edits ? <section className="card table-card" id="registro">
        <div className="card-head"><h2>Registrar avance</h2><Segmented label="Qué actividades" value={list} onChange={setList} options={[{ value: "atrasadas", label: `Atrasadas (${late.length})` }, { value: "hoy", label: `Todas las de hoy (${today.length})` }]} /></div>
        {rows.length ? (
          <div className="table-wrap"><table className="table register">
            <thead><tr><th scope="col">Actividad</th><th scope="col">Debía terminar</th><th scope="col">Avance</th><th scope="col">Minutos reales<small>De reloj</small></th><th scope="col">Motivo de espera</th><th scope="col"><span className="sr">Guardar</span></th></tr></thead>
            <tbody>{rows.map((t) => <RegisterRow key={t.id} task={t} end={late.find((o) => o.task.id === t.id)?.end} />)}</tbody>
          </table></div>
        ) : <Empty>No hay actividades atrasadas en este corte.</Empty>}
      </section> : null}

      {cell ? (
        <Modal title={`${areaOf(cell.area).name}, ${dayLabel(cell.day)}`} onClose={() => setCell(null)}>
          {() => {
            const load = loadOf(plan, cell.area, cell.day);
            return (
              <div className="stack">
                <p className={load.over ? "bad-text" : undefined}>{hours(load.load)} de trabajo para {hours(load.capacity)} de capacidad{load.overtime ? ` y ${hours(load.overtime)} extra` : ""}. {load.over ? `Faltan ${hours(load.over)}.` : `Quedan ${hours(Math.max(0, load.capacity - load.load))} libres.`}</p>
                <Bar value={load.ratio} tone={loadTone(load)} />
                <ul className="task-list">{tasksIn(plan.tasks, cell.area, cell.day).map((t) => <li key={t.id}><b>{t.opp}, {t.name}</b><span>{hours(t.minutes)}, {plural(t.people, "persona")}, avance {pctOf(plan, t.id)} %</span></li>)}</ul>
              </div>
            );
          }}
        </Modal>
      ) : null}
    </>
  );
}

function RegisterRow({ task, end }: { task: Task; end?: number }) {
  const plan = usePlan();
  const saved = plan.progress[task.id];
  const wait = openWait(plan, task.id);
  /* Solo se guarda aquí lo que la persona tocó; el resto sale siempre del plan. */
  const [draft, setDraft] = useState<{ pct?: string; reason?: string }>({});
  const pct = draft.pct ?? String(saved?.pct ?? 0);
  /* Lo que ya está hecho no espera nada: al 100 % la espera se cierra. */
  const done = pct === "100";
  const reason = done ? "" : draft.reason ?? wait?.reason ?? "";
  const [text, setText] = useState("");
  const [unreadable, setUnreadable] = useState("");
  const [saving, setSaving] = useState(false);
  const steps = [...new Set([0, 25, 50, 75, 100, saved?.pct ?? 0])].sort((a, b) => a - b);
  const keep = saved?.minutes === undefined ? "Aún no hay minutos registrados." : `Se conserva ${saved.minutes} min.`;

  const save = async () => {
    const minutes = text.trim() ? parseMinutes(text) : undefined;
    setUnreadable(minutes === null ? text : "");
    setSaving(true);
    /* Un tiempo ilegible no toca el valor anterior ni impide guardar lo demás (RF-19). */
    const saved = await commit({
      method: "PUT", path: `/blocks/${task.id}/progress`, 
      /* Solo lo que se tocó: lo demás puede haberlo cambiado otra persona hace un momento. */
      body: { ...(draft.pct !== undefined && { pct: Number(pct) }), minutes: minutes ?? null, ...(draft.reason !== undefined && { reason: reasonId(reason) }) },
      message: `${task.opp}, ${task.name}: avance ${pct} % guardado${minutes === null ? "; los minutos no se entendieron" : ""}.`,
    });
    setSaving(false);
    if (!saved) return;
    /* Lo que se haya escrito mientras se guardaba no se pierde. */
    setDraft((now) => (now === draft ? {} : now));
    if (minutes !== null) setText((now) => (now === text ? "" : now));
  };

  return (
    <tr>
      <th scope="row">{task.opp} <span className="normal">{task.name}</span><small>{areaOf(task.area).name}, {hours(task.minutes)}</small></th>
      <td data-label="Debía terminar" className="nowrap">{end === undefined ? dayLabel(task.day) : `${dayLabel(task.day)}, ${clockAt(end, task.day)}`}</td>
      <td data-label="Avance"><label className="sr" htmlFor={`p-${task.id}`}>Avance de {task.name}</label><select id={`p-${task.id}`} value={pct} onChange={(e) => setDraft({ ...draft, pct: e.target.value })}>{steps.map((n) => <option key={n} value={n}>{n} %</option>)}</select></td>
      <td data-label="Minutos reales"><div className="field"><label className="sr" htmlFor={`m-${task.id}`}>Minutos reales de {task.name}</label>
        <input id={`m-${task.id}`} className="short" value={text} placeholder={saved?.minutes === undefined ? "45 o 1:30" : String(saved.minutes)} onChange={(e) => setText(e.target.value)} aria-invalid={unreadable ? true : undefined} aria-describedby={unreadable ? `m-${task.id}-e` : undefined} />
        {unreadable ? <p className="error" id={`m-${task.id}-e`} role="alert">No se entiende «{unreadable}». {keep}</p> : null}</div></td>
      <td data-label="Motivo de espera" className="wide"><label className="sr" htmlFor={`w-${task.id}`}>Motivo de espera de {task.name}</label><select id={`w-${task.id}`} disabled={done} value={reason} onChange={(e) => setDraft({ ...draft, reason: e.target.value })}><option value="">Sin espera</option>{WAIT_REASONS.map((r) => <option key={r.id}>{r.name}</option>)}</select></td>
      <td><button type="button" className={`btn${text.trim() || Object.keys(draft).length ? " primary" : ""}`} disabled={saving} onClick={save}>Guardar<span className="sr"> {task.name}</span></button></td>
    </tr>
  );
}

/** Ancho real del contenedor, para que el texto del gráfico conserve su tamaño en cualquier pantalla. */
function useWidth() {
  const ref = useRef<HTMLDivElement>(null);
  const subscribe = useCallback((listener: () => void) => {
    const observer = new ResizeObserver(listener);
    if (ref.current) observer.observe(ref.current);
    return () => observer.disconnect();
  }, []);
  const width = useSyncExternalStore(subscribe, () => ref.current?.clientWidth ?? 900, () => 900);
  return { ref, width };
}

function Curve({ against, measure }: { against: Against; measure: Measure }) {
  const plan = usePlan();
  const { ref, width } = useWidth();
  const days = weekDays(0);
  const first = days[0].id;
  const count = days.length;
  const at = (day: number, clock: number) => score(plan, inThisWeek, against, measure, { day, clock });
  const plannedPoints = [0, ...days.map((d) => at(d.id, 24 * 60).planned)];
  const total = plannedPoints[count] || 1;
  const today = NOW.day - first;
  const cut = today + workedUntil(NOW.day, NOW.clock) / (DAYS[NOW.day].minutes || 1);
  const now = at(NOW.day, NOW.clock);
  /* El avance se anota por actividad, sin fecha: lo hecho hasta un día es lo de sus actividades y las anteriores. */
  const doneBy = (day: number) => Math.min(now.earned, plan.tasks.filter((t) => inThisWeek(t) && t.day <= day).reduce((n, t) => n + earned(plan, t, measure), 0));

  const height = 280, left = 52, right = 16, top = 28, bottom = 30;
  const max = Math.ceil(total / 60 / 100) * 100 * 60;
  const x = (day: number) => left + ((width - left - right) * day) / count;
  const y = (minutes: number) => top + (height - top - bottom) * (1 - minutes / max);
  const line = (points: [number, number][]) => points.map(([a, b]) => `${x(a).toFixed(1)},${y(b).toFixed(1)}`).join(" ");
  const narrow = width < 520;
  const made = line([[0, 0], ...days.slice(0, today).map((d, i) => [i + 1, doneBy(d.id)] as [number, number]), [cut, now.earned]]);
  /* Al señalar un día se leen sus cifras al cierre; de los que no han llegado, solo el plan. */
  const [hover, setHover] = useState<number | null>(null);
  const shown = hover === null ? null : { day: days[hover], planned: plannedPoints[hover + 1], earned: days[hover].id > NOW.day ? null : days[hover].id === NOW.day ? now.earned : doneBy(days[hover].id) };

  return (
    <div ref={ref} className="curve-box">
      <p className="legend"><span><i className="key-line" />Planificado: {hours(now.planned)} a esta hora</span><span><i className="key-line done" />Hecho: {hours(now.earned)}</span></p>
      <svg className="curve" onPointerLeave={() => setHover(null)} onPointerMove={(e) => setHover(Math.min(count - 1, Math.max(0, Math.floor(((e.clientX - e.currentTarget.getBoundingClientRect().left - left) * count) / (width - left - right)))))} width={width} height={height} viewBox={`0 0 ${width} ${height}`} role="img" aria-label={`A las ${hhmm(NOW.clock)} del ${dayLabel(NOW.day)} tocaban ${hours(now.planned)} y hay ${hours(now.earned)} hechas, de ${hours(total)} en la semana.`}>
        {Array.from({ length: max / 6000 + 1 }, (_, i) => i * 6000).filter((v) => v % (max > 30000 ? 12000 : 6000) === 0).map((v) => (
          <g key={v}><line x1={left} x2={width - right} y1={y(v)} y2={y(v)} className="grid" /><text x={left - 8} y={y(v) + 4} textAnchor="end">{hours(v)}</text></g>
        ))}
        {days.map((d) => <text key={d.id} x={x(d.id - first + 0.5)} y={height - 8} textAnchor="middle" className={d.id === NOW.day ? "strong" : undefined}>{narrow ? d.short : `${d.short} ${d.date}`}</text>)}
        <line x1={x(cut)} x2={x(cut)} y1={top} y2={height - bottom} className="cut" />
        <text x={x(cut)} y={16} textAnchor="middle" className="strong">Corte {hhmm(NOW.clock)}</text>
        <polyline points={line(plannedPoints.map((v, i) => [i, v]))} className="planned" />
        <polygon points={`${made} ${x(cut)},${y(0)} ${x(0)},${y(0)}`} className="area" />
        <polyline points={made} className="done" />
        {hover === null ? null : <line x1={x(hover + 1)} x2={x(hover + 1)} y1={top} y2={height - bottom} className="cross" />}
        <circle cx={x(cut)} cy={y(now.planned)} r="5" className="dot-planned" /><circle cx={x(cut)} cy={y(now.earned)} r="5" className="dot-done" />
      </svg>
      {shown ? <div className="tip" aria-hidden="true" style={{ transform: `translate(${Math.min(width - 190, Math.max(left, x(hover!) - 20))}px, 8px)` }}><b>{dayLabel(shown.day.id)}</b><br />Planificado: {hours(shown.planned)}{shown.earned === null ? null : <><br />Hecho: {hours(shown.earned)}</>}</div> : null}
    </div>
  );
}
