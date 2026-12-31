"use client";

import Link from "next/link";
import { useMemo, useState } from "react";

import { DAYS, dayLabel, isoLabel, NOW, weekDays } from "@/lib/calendar";
import { hours, percent, plural } from "@/lib/format";
import { delivered, finishDay, isLate, loadOf, openWait, oppStatus, overloads, pctOf, routeStep, staffIn, tasksIn } from "@/lib/plan";
import { areaOf, AREAS, FAMILIES } from "@/lib/reference";
import { can } from "@/lib/roles";
import { programBook } from "@/lib/workbook";
import type { Task } from "@/lib/types";

import { Icon } from "../icon";
import { useShell } from "../shell";
import { useDownloadBook } from "../use-download-book";
import { usePlan } from "../store";
import { Bar, Empty, loadText, loadTone, Notice, PageHead, Pill, Route, Segmented, Swatch } from "../ui";

const VISIBLE = 2;

export function Week({ initialOrder }: { initialOrder: string }) {
  const plan = usePlan();
  const { openOpp, user } = useShell();
  const downloadBook = useDownloadBook();
  const [view, setView] = useState<"area" | "pedido">("area");
  const [week, setWeek] = useState(0);
  const [day, setDay] = useState(NOW.day);
  const [area, setArea] = useState("");
  const [chosen, setOrder] = useState(initialOrder);
  /* Si el pedido ya no existe, por ejemplo al deshacer su registro, no filtra nada. */
  const order = plan.orders.some((o) => o.id === chosen) ? chosen : "";
  const [family, setFamily] = useState("");
  const [risky, setRisky] = useState(false);
  const [open, setOpen] = useState<ReadonlySet<string>>(new Set());
  const [all, setAll] = useState(false);
  /* Solo cuenta en pantallas angostas: en las demás los filtros están siempre a la vista. */
  const [filters, setFilters] = useState(false);

  const status = useMemo(() => new Map(plan.opps.map((o) => [o.id, oppStatus(plan, o)])), [plan]);
  const orders = new Map(plan.orders.map((o) => [o.id, o]));
  const opps = new Map(plan.opps.map((o) => [o.id, o]));
  const matches = (id: string) => {
    const opp = opps.get(id)!;
    return (!order || opp.order === order) && (!family || opp.family === family) &&
      (!risky || ["bad", "warn", "hold"].includes(status.get(id)!.tone));
  };
  const filtered = Boolean(area || order || family || risky);
  const days = weekDays(week);
  const weeks = [...new Set(DAYS.map((d) => d.week))];
  const over = overloads(plan);
  const shown = plan.opps.filter((o) => matches(o.id) && (!area || plan.tasks.some((t) => t.opp === o.id && t.area === area)));

  const visible = (inWeek: number) => plan.tasks.some((t) => DAYS[t.day].week === inWeek && matches(t.opp) && (!area || t.area === area));
  const elsewhere = view === "area" && filtered && !visible(week)
    ? weeks.filter(visible).toSorted((a, b) => Math.abs(a - week) - Math.abs(b - week))[0] : undefined;

  const goWeek = (next: number) => {
    setWeek(next);
    setDay(next === 0 ? NOW.day : weekDays(next)[0].id);
  };
  const toggle = (key: string) => {
    const next = new Set(open);
    if (!next.delete(key)) next.add(key);
    setOpen(next);
  };
  const clear = () => { setArea(""); setOrder(""); setFamily(""); setRisky(false); };

  const card = (task: Task) => {
    const opp = opps.get(task.opp)!;
    const own = orders.get(opp.order)!;
    const wait = openWait(plan, task.id);
    const done = pctOf(plan, task.id) === 100;
    return (
      <li key={task.id}>
        <button type="button" className={`task${wait ? " hold" : ""}${done ? " done" : ""}`} onClick={() => openOpp(task.opp)}>
          <span className="task-top"><Swatch color={own.color} /><b>{task.opp}</b><span>{hours(task.minutes)}</span>{done ? <><Icon name="check" /><span className="sr">, hecho</span></> : null}</span>
          <span className="task-name">{task.name}</span>
          {(own.priority === "alta" && !done) || task.lot || wait ? (
            <span className="tags">
              {own.priority === "alta" && !done ? <span className="tag high">Alta</span> : null}
              {task.lot ? <span className="tag">{task.lot}</span> : null}
              {wait ? <span className="tag hold">En espera</span> : null}
            </span>
          ) : null}
        </button>
      </li>
    );
  };

  return (
    <>
      <PageHead
        icon="week"
        title="Programa de la semana"
        actions={<>
          <button type="button" className="btn" onClick={() => downloadBook(`programa-${days[0].iso}.xlsx`, programBook(plan, days.map((d) => d.id)))}>Descargar Excel</button>
          <Segmented label="Ver el programa" value={view} onChange={setView} options={[{ value: "area", label: "Por área" }, { value: "pedido", label: "Por pedido" }]} />
          <div className="week-nav">
            <button type="button" className="icon-btn" aria-label="Semana anterior" disabled={!weeks.includes(week - 1)} onClick={() => goWeek(week - 1)}><Icon name="left" /></button>
            <b aria-live="polite">{days[0].date} a {days.at(-1)!.date}</b>
            <button type="button" className="icon-btn" aria-label="Semana siguiente" disabled={!weeks.includes(week + 1)} onClick={() => goWeek(week + 1)}><Icon name="right" /></button>
          </div>
        </>}
      >
        {plural(plan.tasks.filter((t) => DAYS[t.day].week === week).length, "actividad", "actividades")} en {AREAS.length} áreas
      </PageHead>

      {over.map(({ area: id, day: on, load }) => (
        <Notice key={`${id}${on}`} tone="bad" title={`${areaOf(id).name} no alcanza el ${dayLabel(on)}`} actions={can(user, "produccion.editar") ? <Link className="btn primary" href="/sistema/reprogramar">Ver cómo resolverlo</Link> : null}>
          <p>Hay {hours(load.load)} de trabajo para {hours(load.capacity)} de capacidad. Faltan {hours(load.over)}.</p>
        </Notice>
      ))}

      <button type="button" className="btn filter-btn" aria-expanded={filters} aria-controls="filters" onClick={() => setFilters(!filters)}><Icon name="filter" />Filtros{filtered ? ` (${[area, order, family, risky].filter(Boolean).length})` : ""}</button>
      <div className={`toolbar card${filters ? "" : " folded"}`} id="filters">
        <div className="field"><label htmlFor="f-area">Área</label>
          <select id="f-area" value={area} onChange={(e) => setArea(e.target.value)}><option value="">Todas</option>{AREAS.map((a) => <option key={a.id} value={a.id}>{a.name}</option>)}</select></div>
        <div className="field"><label htmlFor="f-order">Pedido</label>
          <select id="f-order" value={order} onChange={(e) => setOrder(e.target.value)}><option value="">Todos</option>{plan.orders.map((o) => <option key={o.id}>{o.id}</option>)}</select></div>
        <div className="field"><label htmlFor="f-family">Familia</label>
          <select id="f-family" value={family} onChange={(e) => setFamily(e.target.value)}><option value="">Todas</option>{Object.entries(FAMILIES).map(([id, f]) => <option key={id} value={id}>{f.name}</option>)}</select></div>
        <label className="check"><input type="checkbox" checked={risky} onChange={(e) => setRisky(e.target.checked)} />Solo con problemas</label>
        {view === "area" ? <label className="check"><input type="checkbox" checked={all} onChange={(e) => setAll(e.target.checked)} />Mostrar todo</label> : null}
        {filtered ? <button type="button" className="btn quiet" onClick={clear}>Quitar filtros</button> : null}
      </div>

      {view === "area" ? (
        <div className="week-wrap">
          {elsewhere !== undefined ? (
            <Notice tone="idle" actions={<button type="button" className="btn" onClick={() => goWeek(elsewhere)}>Ver la semana del {weekDays(elsewhere)[0].date}</button>}>
              <p>Con estos filtros no hay nada esta semana: está en la del {weekDays(elsewhere)[0].date}.</p>
            </Notice>
          ) : null}
          <div className="day-tabs" role="group" aria-label="Día">
            {days.map((d) => (
              <button key={d.id} type="button" aria-pressed={d.id === day} onClick={() => setDay(d.id)}>
                {d.short}<small>{d.date.split(" ")[0]}</small>{over.some((o) => o.day === d.id) ? <span className="dot"><span className="sr">, con sobrecarga</span></span> : null}
              </button>
            ))}
          </div>
          <table className="week">
            <caption className="sr">Actividades por área y día</caption>
            <thead>
              <tr>
                <th scope="col">Área</th>
                {days.map((d) => (
                  <th scope="col" key={d.id} className={`${d.id === NOW.day ? "today" : ""}${d.id === day ? " sel" : ""}`}>
                    {d.short} {d.date}<small>{d.id === NOW.day ? "Hoy, " : ""}{d.minutes ? `${hours(d.minutes)} por persona` : "Sin turno"}</small>
                  </th>
                ))}
              </tr>
            </thead>
            <tbody>
              {AREAS.filter((a) => !area || a.id === area).map((a) => (
                <tr key={a.id}>
                  <th scope="row">{a.name}<small>{plural(staffIn(plan, a.id, week === 0 ? NOW.day : days[0].id), "persona")}</small></th>
                  {days.map((d) => {
                    const every = tasksIn(plan.tasks, a.id, d.id);
                    const list = every.filter((t) => matches(t.opp));
                    const load = loadOf(plan, a.id, d.id);
                    const key = `${a.id}-${d.id}`;
                    const expanded = all || open.has(key);
                    return (
                      <td key={d.id} className={`${load.over > 0 ? "over" : ""}${d.id === NOW.day ? " today" : ""}${d.id === day ? " sel" : ""}`}>
                        <div className="cell">
                          {list.length ? <ul>{(expanded ? list : list.slice(0, VISIBLE)).map(card)}</ul> : <p className="muted">{every.length ? "Nada con este filtro" : "Libre"}</p>}
                          {list.length > VISIBLE && !all ? (
                            <button type="button" className="more" aria-expanded={expanded} onClick={() => toggle(key)}>{expanded ? "Ver menos" : `Ver ${list.length - VISIBLE} más`}</button>
                          ) : null}
                          {every.length ? (
                            <div className={`cell-load${load.over > 0 ? " bad-text" : ""}`}>
                              <span>{loadText(load)}</span><span>{hours(load.load)} de {hours(load.capacity)}</span>
                              <Bar value={load.ratio} tone={loadTone(load)} />
                              {load.overtime ? <span className="wide">Con {hours(load.overtime)} extra</span> : null}
                            </div>
                          ) : null}
                        </div>
                      </td>
                    );
                  })}
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      ) : (
        <div className="stack">
          {plan.orders.toSorted((a, b) => (a.priority === "alta" ? 0 : 1) - (b.priority === "alta" ? 0 : 1)).map((o) => {
            const lines = shown.filter((x) => x.order === o.id);
            if (!lines.length) return null;
            return (
              <section className="card table-card" key={o.id} aria-labelledby={`h-${o.id}`}>
                <h2 id={`h-${o.id}`}><Swatch color={o.color} />{o.id}{o.priority === "alta" ? <span className="tag high">Prioridad alta</span> : null}</h2>
                <div className="table-wrap">
                  <table className="table">
                    <thead><tr><th scope="col">O.P.P.</th><th scope="col">Producto</th><th scope="col">Ruta</th><th scope="col">Comercial</th><th scope="col">Termina</th><th scope="col">Estado</th></tr></thead>
                    <tbody>
                      {lines.map((opp) => {
                        const finish = finishDay(plan.tasks, opp.id);
                        return (
                          <tr key={opp.id}>
                            <th scope="row"><button type="button" className="link" onClick={() => openOpp(opp.id)}>{opp.id}</button></th>
                            <td data-label="Producto" className="wide">{opp.product}<small>{plural(opp.qty, "unidad", "unidades")}, {delivered(opp)} entregadas ({percent(delivered(opp) / opp.qty)})</small></td>
                            <td data-label="Ruta" className="wide"><Route opp={opp} step={routeStep(plan, opp)} /></td>
                            <td data-label="Comercial" className="nowrap">{isoLabel(opp.commercial)}</td>
                            <td data-label="Termina" className={`nowrap${isLate(opp, finish) ? " bad-text" : ""}`}>{finish === null ? "Sin actividades" : dayLabel(finish)}</td>
                            <td data-label="Estado"><Pill {...status.get(opp.id)!} /></td>
                          </tr>
                        );
                      })}
                    </tbody>
                  </table>
                </div>
              </section>
            );
          })}
          {shown.length ? null : <Empty>Ninguna O.P.P. cumple estos filtros.</Empty>}
        </div>
      )}
    </>
  );
}
