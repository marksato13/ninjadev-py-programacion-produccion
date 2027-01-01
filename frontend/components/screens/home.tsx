"use client";

import Link from "next/link";
import type { CSSProperties } from "react";

import { clockAt, DAYS, dayLabel, hhmm, inThisWeek, NEXT, nextName, NOW, weekDays, workedUntil } from "@/lib/calendar";
import { hours, index, lowerFirst, percent, plural } from "@/lib/format";
import { finishDay, loadOf, openWait, oppStatus, overdue, overloads, pctOf, score, spiStatus, tasksIn, weekScore } from "@/lib/plan";
import { GREETING, skyAt } from "@/lib/portal";
import { AREAS } from "@/lib/reference";
import type { Plan } from "@/lib/types";

import { Icon, type IconName } from "../icon";
import { useAlerts, useShell } from "../shell";
import { usePlan } from "../store";
import { Bar, Empty, loadText, loadTone, Pill, Sign, Swatch } from "../ui";

/** Cada día, lo planificado y dentro lo hecho. Al señalar un día salen sus cifras. */
function WeekColumns({ plan }: { plan: Plan }) {
  const days = weekDays(0).map((d) => ({ ...d, ...score(plan, (t) => t.day === d.id, undefined, undefined, { day: d.id, clock: 24 * 60 }) }));
  const top = Math.max(1, ...days.map((d) => Math.max(d.planned, d.earned)));
  const part = (minutes: number) => ({ "--v": minutes / top }) as CSSProperties;
  return (
    <>
      <p className="legend"><span><i className="key-plan" />Planificado</span><span><i className="key-fill" />Hecho</span></p>
      <div className="columns">
        {days.map((d) => (
          <button type="button" key={d.id} className={`column${d.id === NOW.day ? " today" : ""}`}>
            <span className="column-plot"><i className="plan" style={part(d.planned)} /><i className="made" style={part(d.earned)} /></span>
            <span className="column-name">{d.short}<small>{d.id === NOW.day ? "Hoy" : d.date}</small></span>
            <span className="sr">: {hours(d.earned)} hechas de {hours(d.planned)} planificadas</span>
            <span className="tip" aria-hidden="true">Planificado: {hours(d.planned)}<br />Hecho: {hours(d.earned)}</span>
          </button>
        ))}
      </div>
    </>
  );
}

export function Home() {
  const plan = usePlan();
  const alerts = useAlerts();
  const { openOpp, user } = useShell();
  const week = weekScore(plan);
  const days = weekDays(0);
  const next = nextName();
  const worked = workedUntil(NOW.day, NOW.clock);
  const working = AREAS.map((area) => {
    const today = tasksIn(plan.tasks, area.id, NOW.day);
    return {
      area, total: today.length, done: today.filter((t) => pctOf(plan, t.id) === 100).length,
      now: today.filter((t) => pctOf(plan, t.id) < 100 && t.slot.start <= worked && t.slot.end > worked),
    };
  });
  const active = working.filter((w) => w.now.length);
  const idle = working.filter((w) => !w.now.length);
  const total = working.reduce((n, w) => n + w.total, 0);
  const done = working.reduce((n, w) => n + w.done, 0);
  const soon = plan.opps
    .map((opp) => ({ opp, status: oppStatus(plan, opp), finish: finishDay(plan.tasks, opp.id) }))
    .filter((x) => x.status.tone !== "ok" || x.status.text === "En plazo")
    .sort((a, b) => a.opp.commercial.localeCompare(b.opp.commercial))
    .slice(0, 6);

  const tomorrow = plan.tasks.filter((t) => t.day === NEXT);
  const empty = tomorrow.filter((t) => !t.people).length;
  const late = overdue(plan).length;
  const over = new Set(overloads(plan).map((o) => o.day)).size;
  const doors: { href: string; icon: IconName; title: string; text: string; bad?: boolean }[] = [
    { href: "/sistema/pedidos", icon: "order", title: "Registrar un pedido", text: `${plural(plan.orders.length, "pedido")} en el sistema` },
    { href: "/sistema/programa", icon: "week", title: "Ver la semana", text: plural(plan.tasks.filter(inThisWeek).length, "actividad", "actividades") },
    { href: "/sistema/reprogramar", icon: "shift", title: "Reprogramar", text: over ? `${plural(over, "día")} sin capacidad` : "Todo cabe", bad: over > 0 },
    { href: "/sistema/personas", icon: "people", title: "Asignar personas", text: empty ? `${plural(empty, "actividad", "actividades")} sin gente` : `${next} está cubierto`, bad: empty > 0 },
    { href: "/sistema/hoja", icon: "sheet", title: "Hoja del día", text: `${plural(tomorrow.length, "actividad", "actividades")}, ${lowerFirst(next)}` },
    { href: "/sistema/avance", icon: "progress", title: "Registrar avance", text: late ? plural(late, "atrasada") : "Todo al día", bad: late > 0 },
  ];

  return (
    <>
      <header className="greeting">
        <div>
          <h1>{GREETING[skyAt(NOW.clock)]}, {user.name}</h1>
          <p>{DAYS[NOW.day].name} {DAYS[NOW.day].date}, semana del {days[0].date} al {days.at(-1)!.date}</p>
        </div>
        <Link className="btn primary" href="/sistema/avance#registro">Registrar avance de hoy</Link>
      </header>

      <dl className="figures">
        <div className="main">
          <dt><Icon name="target" />Cumplimiento del plan</dt>
          <dd className="pair"><span className="value">{week.spi === null ? "Sin datos" : index(week.spi)}</span><Pill {...spiStatus(week.spi)} /></dd>
          <dd><Bar value={week.done} mark={week.due} /></dd>
          <dd>{percent(week.done)} hecho; a esta hora tocaba el {percent(week.due)}</dd>
        </div>
        <div><dt><Icon name="done" />Hechas hoy</dt><dd className="value">{done}</dd><dd>de {plural(total, "actividad", "actividades")}</dd></div>
        <div><dt><Icon name="hourglass" />Atrasadas</dt><dd className={`value${late ? " bad-text" : ""}`}>{late}</dd><dd>{late ? "debían haber terminado" : "todo al día"}</dd></div>
        <div><dt><Icon name="week" />Días sin capacidad</dt><dd className={`value${over ? " bad-text" : ""}`}>{over}</dd><dd>{over ? "hay que reprogramar" : "todo cabe"}</dd></div>
        <div><dt><Icon name="people" />Sin gente</dt><dd className={`value${empty ? " bad-text" : ""}`}>{empty}</dd><dd>de {plural(tomorrow.length, "actividad", "actividades")}, {lowerFirst(next)}</dd></div>
      </dl>

      <nav aria-label="Accesos directos" className="doors">
        <ul>
          {doors.map((door) => (
            <li key={door.href}><Link href={door.href}><Sign icon={door.icon} /><span><b>{door.title}</b><small className={door.bad ? "bad-text" : undefined}>{door.text}</small></span></Link></li>
          ))}
        </ul>
      </nav>

      <div className="home">
        <section className="card">
          <div className="card-head"><h2>La semana, día a día</h2><Link className="link" href="/sistema/avance">Ver el tablero</Link></div>
          <WeekColumns plan={plan} />
        </section>

        <section className="card">
          <h2>Por resolver</h2>
          {alerts.length ? (
            <ul className="todo">
              {alerts.map((a) => (
                <li key={a.id} className={a.tone}><div><b>{a.title}</b><p>{a.text}</p></div><Link className="btn" href={a.href}>{a.action}<span className="sr">: {a.title}</span></Link></li>
              ))}
            </ul>
          ) : <Empty>Nada pendiente: todo cabe, nada está atrasado ni en espera.</Empty>}
        </section>

        <section className="card full">
          <h2>Carga del {lowerFirst(dayLabel(NEXT))}</h2>
          <ul className="area-bars wide">
            {AREAS.map((area) => {
              const load = loadOf(plan, area.id, NEXT);
              return <li key={area.id}><span>{area.name}</span><Bar value={load.ratio} tone={loadTone(load)} /><span className="num">{loadText(load)}</span></li>;
            })}
          </ul>
        </section>

        <section className="card full">
          <h2>Ahora en planta, {hhmm(NOW.clock)}</h2>
          {active.length ? null : <Empty>Ninguna área tiene trabajo programado a esta hora.</Empty>}
          <ul className="floor">
            {active.map((w) => (
              <li key={w.area.id}>
                <h3>{w.area.name}<small>{w.done} de {w.total} hechas hoy</small></h3>
                {w.now.map((t) => (
                  <button type="button" className={`task${openWait(plan, t.id) ? " hold" : ""}`} key={t.id} onClick={() => openOpp(t.opp)}>
                    <span className="task-top"><Swatch color={plan.orders.find((o) => o.id === plan.opps.find((x) => x.id === t.opp)!.order)!.color} /><b>{t.opp}</b><span>{pctOf(plan, t.id)}&nbsp;%</span></span>
                    <span className="task-name">{t.name}</span>
                    <small>{openWait(plan, t.id) ? "En espera" : !t.people ? "Sin asignar" : t.slot.end > DAYS[NOW.day].minutes ? "No termina hoy" : `Hasta las ${clockAt(t.slot.end, NOW.day)}`}</small>
                  </button>
                ))}
              </li>
            ))}
          </ul>
          {idle.length ? (
            <ul className="floor-idle" aria-label="Áreas sin trabajo a esta hora">
              {idle.map((w) => <li key={w.area.id}><b>{w.area.name}</b><span>{!w.total ? "Sin trabajo hoy" : w.done === w.total ? "Terminó lo de hoy" : `Nada a esta hora, ${w.done} de ${w.total} hechas`}</span></li>)}
            </ul>
          ) : null}
        </section>

        <section className="card full">
          <h2>Próximas entregas</h2>
          <ul className="due two">
            {soon.map(({ opp, status, finish }) => (
              <li key={opp.id}>
                <button type="button" onClick={() => openOpp(opp.id)}>
                  <Swatch color={plan.orders.find((o) => o.id === opp.order)!.color} />
                  <span><b>{opp.id}</b> {opp.product}<small>{finish === null ? "Sin actividades" : `Termina el ${dayLabel(finish)}`}, {plural(opp.qty, "unidad", "unidades")}</small></span>
                  <Pill {...status} />
                </button>
              </li>
            ))}
          </ul>
        </section>
      </div>
    </>
  );
}
