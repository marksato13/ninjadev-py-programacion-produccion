"use client";

import { useState } from "react";

import { DAYS, dayLabel, hhmm, NOW, TOMORROW } from "@/lib/calendar";
import { hours, plural } from "@/lib/format";
import { loadOf } from "@/lib/plan";
import { areaOf, AREAS, WAIT_REASONS } from "@/lib/sample";
import { sheetCsv, sheetRows, sheetText } from "@/lib/sheet";

import { Logo } from "../logo";
import { useShell } from "../shell";
import { notify, usePlan } from "../store";
import { Empty, PageHead } from "../ui";

export function DaySheet() {
  const plan = usePlan();
  const { brand } = useShell();
  const [day, setDay] = useState(TOMORROW);
  const [area, setArea] = useState("");
  const [split, setSplit] = useState(false);
  const rows = sheetRows(plan, day, area);
  const areas = AREAS.filter((a) => rows.some((r) => r.area === a.id));

  const copy = async () => {
    try {
      await navigator.clipboard.writeText(sheetText(rows, day));
      notify("Texto copiado. Pégalo en tu mensaje.");
    } catch {
      notify("El navegador no dejó copiar. Descarga el Excel o imprime la hoja.");
    }
  };
  const download = () => {
    const url = URL.createObjectURL(new Blob([sheetCsv(rows)], { type: "text/csv;charset=utf-8" }));
    const link = document.createElement("a");
    link.href = url;
    link.download = `hoja-${DAYS[day].iso}.csv`;
    link.click();
    URL.revokeObjectURL(url);
  };

  return (
    <>
      <PageHead
        icon="sheet"
        title="Hoja del día"
        actions={<>
          <button type="button" className="btn" disabled={!rows.length} onClick={copy}>Copiar como texto</button>
          <button type="button" className="btn" disabled={!rows.length} onClick={download}>Descargar para Excel</button>
          <button type="button" className="btn primary" disabled={!rows.length} onClick={() => window.print()}>Imprimir en A4</button>
        </>}
      >
        {plural(rows.length, "actividad", "actividades")} en {plural(areas.length, "área")}
      </PageHead>
      <div className="toolbar card">
        <div className="field"><label htmlFor="s-day">Día</label>
          <select id="s-day" value={day} onChange={(e) => setDay(Number(e.target.value))}>
            {DAYS.slice(NOW.day).map((d) => <option key={d.id} value={d.id}>{d.id === NOW.day ? "Hoy, " : d.id === TOMORROW ? "Mañana, " : ""}{dayLabel(d.id)}</option>)}
          </select></div>
        <div className="field"><label htmlFor="s-area">Área</label>
          <select id="s-area" value={area} onChange={(e) => setArea(e.target.value)}><option value="">Todas</option>{AREAS.map((a) => <option key={a.id} value={a.id}>{a.name}</option>)}</select></div>
        <label className="check"><input type="checkbox" checked={split} onChange={(e) => setSplit(e.target.checked)} />Imprimir una hoja por área</label>
      </div>

      {rows.length ? (
        <article className={`sheet${split ? " split" : ""}`}>
          <header>
            <div className="hazard" aria-hidden="true" />
            {brand ? <Logo brand={brand} on="light" width={150} eager /> : null}
            <h2>Hoja de trabajo</h2>
            <p><b>{DAYS[day].name} {DAYS[day].date}</b>, de 08:00 a {hhmm(DAYS[day].close)}{DAYS[day].close > 13 * 60 ? ", refrigerio de 13:00 a 14:00" : ""}</p>
            <p>Motivos de espera: {WAIT_REASONS.map((r, i) => `${i + 1}: ${r}`).join("; ")}. Los minutos son de reloj.</p>
          </header>
          {areas.map((a) => {
            const load = loadOf(plan, a.id, day);
            return (
              <section key={a.id}>
                <h3>{areaOf(a.id).name}<small>{hours(load.load)} de trabajo, {hours(load.capacity)} de capacidad{load.overtime ? `, ${hours(load.overtime)} extra` : ""}</small></h3>
                <div className="table-wrap">
                  <table className="table">
                    <thead><tr><th scope="col">O.P.P. y actividad</th><th scope="col" className="time">Horario</th><th scope="col" className="num">Cant.</th><th scope="col" className="num">Pers.</th><th scope="col" className="num">Min</th><th scope="col" className="hand">Hecho</th><th scope="col" className="hand">Min reales</th><th scope="col" className="hand">Espera y notas</th></tr></thead>
                    <tbody>
                      {rows.filter((r) => r.area === a.id).map((r) => (
                        <tr key={r.id}>
                          <th scope="row">{r.opp}{r.high ? " " : null}{r.high ? <span className="tag high">Alta</span> : null} <span className="normal">{r.name}</span></th>
                          <td data-label="Horario">{r.time}{r.wait ? <small>{r.wait}</small> : null}</td>
                          <td data-label="Cantidad" className="num">{r.qty}</td>
                          <td data-label="Personas" className="num">{r.people}</td>
                          <td data-label="Minutos" className="num">{r.minutes ?? "En espera"}</td>
                          <td className="hand" /><td className="hand" /><td className="hand" />
                        </tr>
                      ))}
                    </tbody>
                  </table>
                </div>
              </section>
            );
          })}
          <footer><p>Entrega, nombre y firma</p><p>Recibe, nombre y firma</p></footer>
        </article>
      ) : <Empty>No hay actividades para ese día y esa área. Elige otro día.</Empty>}
    </>
  );
}
