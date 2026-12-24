"use client";

import { useRef, useState } from "react";

import { duration, type Cell, type Issue, type Week } from "../lib/week.ts";

const plural = (count: number, one: string, many: string) => `${count} ${count === 1 ? one : many}`;

export function WeekBoard({ week }: { week: Week }) {
  const [order, setOrder] = useState("");
  const [day, setDay] = useState(week.todayIndex);
  const board = useRef<HTMLElement>(null);
  const filter = useRef<HTMLSelectElement>(null);

  const visible = (cell: Cell) => (order ? cell.tasks.filter((task) => task.order === order) : cell.tasks);
  const tasksPerDay = week.days.map((_, index) =>
    week.rows.reduce((sum, row) => sum + visible(row.cells[index]).length, 0),
  );
  const total = new Set(week.rows.flatMap((row) => row.cells.flatMap(visible)).map((task) => task.id)).size;

  function showIssue(issue: Issue) {
    setOrder(issue.order);
    setDay(issue.dayIndex);
    board.current?.scrollIntoView({ block: "start" });
  }

  function showAll() {
    setOrder("");
    // El botón desaparece al pulsarlo: sin esto el foco del teclado se pierde.
    filter.current?.focus();
  }

  return (
    <>
      {week.blocked ? (
        <p className="blocked">
          <strong>No se pudo programar la semana.</strong> Hay actividades que dependen unas de otras en
          círculo. Revisa sus dependencias y vuelve a programar.
        </p>
      ) : null}
      {week.issues.length ? (
        <section className="issues" aria-labelledby="issues-title">
          <h2 id="issues-title">
            {plural(week.issues.length, "pedido no llega", "pedidos no llegan")} a su entrega
          </h2>
          <ul>
            {week.issues.map((issue) => (
              <li key={issue.order}>
                <p>
                  <strong>{issue.order} {issue.product}.</strong> {issue.text}
                </p>
                <button type="button" onClick={() => showIssue(issue)}>
                  Ver {issue.order}
                </button>
              </li>
            ))}
          </ul>
        </section>
      ) : null}

      <section className="board" ref={board} aria-labelledby="board-title">
        <h2 id="board-title">Trabajo por área y día</h2>

        <div className="controls">
          <label className="order-filter">
            <span>Pedido</span>
            <select ref={filter} name="order" autoComplete="off" value={order} onChange={(event) => setOrder(event.target.value)}>
              <option value="">Todos los pedidos</option>
              {week.orders.map(({ code, product }) => (
                <option key={code} value={code}>{code} {product}</option>
              ))}
            </select>
          </label>
          {order ? (
            <button type="button" onClick={showAll}>Ver todos los pedidos</button>
          ) : null}
          <p role="status">
            {plural(total, "tarea", "tareas")} en la semana{order ? ` de ${order}` : ""}
          </p>
        </div>

        <fieldset className="day-picker">
          <legend>Día</legend>
          {week.days.map((item, index) => (
            <label key={item.date}>
              <input
                type="radio"
                name="day"
                checked={day === index}
                onChange={() => setDay(index)}
                aria-label={`${item.long}${item.isToday ? ", hoy" : ""}, ${plural(tasksPerDay[index], "tarea", "tareas")}`}
              />
              <span className="day-name">{item.isToday ? "Hoy" : item.short}</span>
              <span className="day-count">{tasksPerDay[index]}</span>
            </label>
          ))}
        </fieldset>

        <table>
          <caption>
            La barra suma las horas de todas las personas del área: 5 h con 3 personas ocupan 15 h.
          </caption>
          <thead>
            <tr>
              <th scope="col">Área</th>
              {week.days.map((item, index) => (
                <th
                  key={item.date}
                  scope="col"
                  className={day === index ? "day chosen" : "day"}
                  aria-current={item.isToday ? "date" : undefined}
                >
                  <abbr title={item.long}>{item.short}</abbr>
                  {item.isToday ? " Hoy" : ""}
                  <small>{duration(item.minutesPerPerson)} por persona</small>
                </th>
              ))}
            </tr>
          </thead>
          <tbody>
            {week.rows.map((row) => (
              <tr key={row.area}>
                <th scope="row">
                  {row.area}
                  <small>{plural(row.people, "persona", "personas")}</small>
                </th>
                {row.cells.map((cell, index) => (
                  <td key={week.days[index].date} className={day === index ? "day chosen" : "day"}>
                    <DayCell cell={cell} order={order} />
                  </td>
                ))}
              </tr>
            ))}
          </tbody>
        </table>
      </section>
    </>
  );
}

function DayCell({ cell, order }: { cell: Cell; order: string }) {
  const tasks = order ? cell.tasks.filter((task) => task.order === order) : cell.tasks;
  const used = cell.tasks.reduce((sum, task) => sum + task.load, 0);
  const chosen = tasks.reduce((sum, task) => sum + task.load, 0);
  const fill = (minutes: number) => ({ transform: `scaleX(${cell.capacity ? minutes / cell.capacity : 0})` });

  return (
    <>
      <div className="load">
        <span className="track" aria-hidden="true">
          <span className="used" style={fill(used)} />
          <span className="own" style={fill(chosen)} />
        </span>
        <span>{used ? `${duration(used)} de ${duration(cell.capacity)}` : `Libre, ${duration(cell.capacity)}`}</span>
      </div>
      {tasks.length ? (
        <ul className="tasks">
          {tasks.map((task) => (
            <li key={task.id} className={task.late ? "late" : undefined}>
              <span className="task-head">
                <strong>{task.order}</strong> <span>{duration(task.minutes)}</span>
              </span>
              <span className="task-name">{task.name}</span>
              <span className="task-notes">
                {task.urgent ? <b className="urgent">Urgente</b> : null}
                {task.late ? <b>Tarde</b> : null}
                {task.people > 1 ? <span>{task.people} personas</span> : null}
                {task.parts > 1 ? <span>Día {task.part} de {task.parts}</span> : null}
              </span>
            </li>
          ))}
        </ul>
      ) : null}
    </>
  );
}
