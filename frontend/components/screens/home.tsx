"use client";

import Link from "next/link";
import type { CSSProperties } from "react";

import { clockAt, DAYS, dayLabel, hhmm, inThisWeek, NEXT, nextName, NOW, weekDays, workedUntil } from "@/lib/calendar";
import { hours, index, lowerFirst, percent, plural } from "@/lib/format";
import { finishDay, loadOf, openWait, oppStatus, overdue, overloads, pctOf, spiStatus, tasksIn, weekScore, type Score } from "@/lib/plan";
import { GREETING, skyAt } from "@/lib/portal";
import { AREAS } from "@/lib/reference";

import type { IconName } from "../icon";
import { useAlerts, useShell } from "../shell";
import { usePlan } from "../store";
import { Bar, Empty, loadText, loadTone, Pill, Sign, Swatch } from "../ui";

/** La semana como carretera: el camión es lo hecho y el poste, lo que tocaba a esta hora. */
function Journey({ week }: { week: Score }) {
  const done = Math.min(1, week.done);
  const place = (value: number) => ({ "--at": value }) as CSSProperties;
  return (
    <div className="journey">
      <div className="lane" aria-hidden="true">
        <i className="painted" style={place(done)} />
        <span className="due-post" style={place(week.due)} />
        <span className="truck" style={place(done)}>
          <svg viewBox="0 0 88 44" width="88" height="44">
            <path d="M4 27h57v7H4z" fill="#fff" stroke="#1b1b1a" strokeWidth="2" /><path d="M61 9h14l9 14v11H61z" fill="#fff" stroke="#1b1b1a" strokeWidth="2" /><path d="M66 14h7l6 9H66z" fill="#1b1b1a" />
            <path d="M30 1 43 14 30 27 17 14Z" fill="#f7a600" stroke="#1b1b1a" strokeWidth="2.500" /><path d="M30 8v12" stroke="#1b1b1a" strokeWidth="3" />
            <circle cx="18" cy="36" r="7" fill="#1b1b1a" stroke="#fff" strokeWidth="2" /><circle cx="70" cy="36" r="7" fill="#1b1b1a" stroke="#fff" strokeWidth="2" />
          </svg>
        </span>
      </div>
      <p><b>{percent(week.done)} hecho</b><span>A esta hora tocaba el {percent(week.due)}</span><span>Trabajo de la semana: {hours(week.total)}</span></p>
    </div>
  );
}

export function Home() {
  const plan = usePlan();
  const alerts = useAlerts();
  const { openOpp, user } = useShell();
  const sky = skyAt(NOW.clock);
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
      <header className={`hero ${sky}`}>
        <div className="hero-top">
          <div>
            <h1>{GREETING[sky]}, {user.name}</h1>
            <p>{DAYS[NOW.day].name} {DAYS[NOW.day].date}, semana del {days[0].date} al {days.at(-1)!.date}. {total && done === total ? `Las ${total} actividades de hoy están terminadas.` : `Hoy van ${done} de ${total} actividades terminadas.`}</p>
          </div>
          <dl><dt>Cumplimiento</dt><dd>{week.spi === null ? "Sin datos" : index(week.spi)}</dd><dd><Pill {...spiStatus(week.spi)} /></dd></dl>
        </div>
        <Journey week={week} />
      </header>

      <nav aria-label="Accesos directos" className="doors">
        <ul>
          {doors.map((door) => (
            <li key={door.href}><Link href={door.href}><Sign icon={door.icon} /><span><b>{door.title}</b><small className={door.bad ? "bad-text" : undefined}>{door.text}</small></span></Link></li>
          ))}
        </ul>
      </nav>

      <div className="home">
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

        <section className="card">
          <h2>{next}, {dayLabel(NEXT)}</h2>
          <ul className="area-bars">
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
