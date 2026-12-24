"use client";

import Link from "next/link";

import { clockAt, DAYS, hhmm, NOW, TOMORROW, workedUntil } from "@/lib/calendar";
import { hours, index, percent, plural } from "@/lib/format";
import { finishDay, loadOf, openWait, oppStatus, pctOf, score, spiStatus, tasksIn, timetable } from "@/lib/plan";
import { AREAS } from "@/lib/sample";

import { useAlerts, useShell } from "../shell";
import { usePlan } from "../store";
import { Bar, Empty, loadText, loadTone, PageHead, Pill, Swatch } from "../ui";

export function Home() {
  const plan = usePlan();
  const alerts = useAlerts();
  const { openOpp } = useShell();
  const week = score(plan, (t) => t.day < 6);
  const slots = timetable(plan);
  const worked = workedUntil(NOW.day, NOW.clock);
  const working = AREAS.map((area) => {
    const today = tasksIn(plan.tasks, area.id, NOW.day);
    return {
      area, total: today.length, done: today.filter((t) => pctOf(plan, t.id) === 100).length,
      now: today.filter((t) => pctOf(plan, t.id) < 100 && slots.get(t.id)!.start <= worked && slots.get(t.id)!.end > worked),
    };
  });
  const soon = plan.opps
    .map((opp) => ({ opp, status: oppStatus(plan, opp), finish: finishDay(plan.tasks, opp.id) }))
    .filter((x) => x.status.tone !== "ok" || x.status.text === "En plazo")
    .sort((a, b) => a.opp.commercial.localeCompare(b.opp.commercial))
    .slice(0, 6);

  return (
    <>
      <PageHead title="Inicio">{DAYS[NOW.day].name} {DAYS[NOW.day].date}, semana del {DAYS[0].date} al {DAYS[5].date}</PageHead>

      <div className="home">
        <section className="card">
          <h2>Por resolver</h2>
          {alerts.length ? (
            <ul className="todo">
              {alerts.map((a) => (
                <li key={a.id} className={a.tone}><div><b>{a.title}</b><p>{a.text}</p></div><Link className="btn" href={a.href}>Resolver<span className="sr">: {a.title}</span></Link></li>
              ))}
            </ul>
          ) : <Empty>Nada pendiente: todo cabe, nada está atrasado ni en espera.</Empty>}
        </section>

        <section className="card">
          <h2>Cumplimiento de la semana</h2>
          <p className="figure">{week.spi === null ? "Sin datos" : index(week.spi)}</p>
          <p><Pill {...spiStatus(week.spi)} /></p>
          <p className="muted">Hecho el {percent(week.done)} del trabajo de la semana. A esta hora tocaba el {percent(week.due)}.</p>
          <Link href="/avance">Ver el tablero de avance</Link>
        </section>

        <section className="card full">
          <h2>Ahora en planta, {hhmm(NOW.clock)}</h2>
          <ul className="floor">
            {working.map(({ area, total, done, now }) => (
              <li key={area.id}>
                <h3>{area.name}<small>{total ? `${done} de ${total} hechas hoy` : "Sin trabajo hoy"}</small></h3>
                {now.length ? now.map((t) => (
                  <button type="button" className={`task${openWait(plan, t.id) ? " hold" : ""}`} key={t.id} onClick={() => openOpp(t.opp)}>
                    <span className="task-top"><Swatch color={plan.orders.find((o) => o.id === plan.opps.find((x) => x.id === t.opp)!.order)!.color} /><b>{t.opp}</b><span>{pctOf(plan, t.id)}&nbsp;%</span></span>
                    <span className="task-name">{t.name}</span>
                    <small>{openWait(plan, t.id) ? "En espera" : !t.people ? "Sin asignar" : slots.get(t.id)!.end > DAYS[NOW.day].minutes ? "No termina hoy" : `Hasta las ${clockAt(slots.get(t.id)!.end)}`}</small>
                  </button>
                )) : <p className="muted">{total ? "Nada programado a esta hora" : "Libre"}</p>}
              </li>
            ))}
          </ul>
        </section>

        <section className="card">
          <h2>Mañana, {DAYS[TOMORROW].name.toLowerCase()} {DAYS[TOMORROW].date}</h2>
          <ul className="area-bars">
            {AREAS.map((area) => {
              const load = loadOf(plan, area.id, TOMORROW);
              return (
                <li key={area.id}><span>{area.name}</span><Bar value={load.ratio} tone={loadTone(load)} /><span className="num">{loadText(load)}</span><small>{hours(Math.max(0, load.capacity - load.load))} libres</small></li>
              );
            })}
          </ul>
          <div className="row"><Link className="btn" href="/personas">Asignar personas</Link><Link className="btn primary" href="/hoja">Abrir la hoja del día</Link></div>
        </section>

        <section className="card">
          <h2>Próximas entregas</h2>
          <ul className="due">
            {soon.map(({ opp, status, finish }) => (
              <li key={opp.id}>
                <button type="button" onClick={() => openOpp(opp.id)}>
                  <Swatch color={plan.orders.find((o) => o.id === opp.order)!.color} />
                  <span><b>{opp.id}</b> {opp.product}<small>{finish === null ? "Sin actividades" : `Termina el ${DAYS[finish].name.toLowerCase()} ${DAYS[finish].date}`}, {plural(opp.qty, "unidad", "unidades")}</small></span>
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
