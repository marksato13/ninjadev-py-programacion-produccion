"use client";

import Link from "next/link";
import { useState } from "react";

import type { ApiSummary } from "@/lib/api";
import { index, money, percent, plural, shortDate } from "@/lib/format";

import { DataTable, Remote } from "../kit";
import type { IconName } from "../icon";
import { Bar, Notice, PageHead, Pill, Segmented, Sign } from "../ui";

/** `part` es la misma cifra de 0 a 1, para dibujarla. `alert` la nombra fuera de su área. */
type Figure = { label: string; value: string; note?: string; bad?: boolean; part?: number; alert?: string };
const share = (part: number, of: number) => (of ? { value: percent(part / of), part: part / of } : { value: "Sin datos" });

/** Tres cifras por área, y a un toque la pantalla de donde salen. */
function areas(s: ApiSummary): { title: string; icon: IconName; href: string; go: string; figures: Figure[] }[] {
  return [
    { title: "Ventas", icon: "quote", href: "/sistema/cotizaciones", go: "Ver cotizaciones", figures: [
      { label: "Por responder", value: String(s.sales.requests_new), note: "solicitudes de la web" },
      { label: "Esperan al cliente", value: money(s.sales.quotes_amount), note: `en ${plural(s.sales.quotes_waiting, "cotización", "cotizaciones")}, sin impuesto` },
      { label: "Se aceptan", ...share(s.sales.won, s.sales.won + s.sales.lost), note: `${s.sales.won} de ${s.sales.won + s.sales.lost} respondidas` },
    ] },
    { title: "Producción", icon: "progress", href: "/sistema/avance", go: "Ver avance", figures: [
      { label: "Cumplimiento", value: s.production.spi === null ? "Sin datos" : index(s.production.spi), note: "de esta semana; 1 es ir al día" },
      { label: "Atrasadas", value: String(s.production.late), alert: "actividades atrasadas", note: "actividades", bad: s.production.late > 0 },
      { label: "Por atender", value: String(s.production.at_risk), note: `de ${s.production.open_lines} O.P.P. sin terminar`, alert: "O.P.P. en riesgo", bad: s.production.at_risk > 0 },
    ] },
    { title: "Almacén y Compras", icon: "cart", href: "/sistema/compras", go: "Ver compras", figures: [
      { label: "Faltan", value: String(s.supply.missing), note: "materiales por pedir", alert: "materiales por pedir", bad: s.supply.missing > 0 },
      { label: "Por llegar", value: money(s.supply.orders_amount), note: `en ${plural(s.supply.orders_open, "orden", "órdenes")}, sin impuesto` },
      { label: "Atrasadas", value: String(s.supply.orders_late), note: "órdenes de compra", alert: "compras atrasadas", bad: s.supply.orders_late > 0 },
    ] },
    { title: "Calidad", icon: "quality", href: "/sistema/calidad", go: "Ver calidad", figures: [
      { label: "Pasan", ...share(s.quality.passed, s.quality.reviewed), note: `${s.quality.passed} de ${s.quality.reviewed} revisadas` },
      { label: "Por decidir", value: String(s.quality.issues_open), note: "no conformidades", alert: "no conformidades por decidir", bad: s.quality.issues_open > 0 },
    ] },
    { title: "Despacho e instalación", icon: "send", href: "/sistema/despachos", go: "Ver despachos", figures: [
      { label: "A tiempo", ...share(s.shipping.on_time, s.shipping.delivered), note: `${s.shipping.on_time} de ${s.shipping.delivered} entregados` },
      { label: "Por entregar", value: String(s.shipping.open), note: s.shipping.late ? `${plural(s.shipping.late, "atrasado")}` : "ninguno atrasado", alert: "despachos por entregar, con atrasos", bad: s.shipping.late > 0 },
      { label: "En obra", value: String(s.shipping.installations_open), note: "instalaciones por terminar" },
    ] },
    { title: "Mantenimiento", icon: "wrench", href: "/sistema/mantenimiento", go: "Ver máquinas", figures: [
      { label: "Paradas", value: String(s.maintenance.stopped), note: `de ${plural(s.maintenance.total, "máquina")}`, alert: "máquinas paradas", bad: s.maintenance.stopped > 0 },
      { label: "Vencidos", value: String(s.maintenance.overdue), note: "preventivos", alert: "preventivos vencidos", bad: s.maintenance.overdue > 0 },
    ] },
  ];
}

/** Lo que no va bien en cualquier área, junto y primero. */
function Attention({ summary }: { summary: ApiSummary }) {
  const bad = areas(summary).flatMap((a) => a.figures.filter((f) => f.bad).map((f) => ({ ...f, area: a.title, href: a.href })));
  return (
    <section className="stack">
      <h2>Necesita atención</h2>
      {bad.length ? <ul className="attention">{bad.map((f) => <li key={`${f.area}${f.label}`}><Link href={f.href}><b>{f.value}</b><span>{f.alert}</span><small>{f.area}</small></Link></li>)}</ul>
        : <Notice tone="ok">Ninguna área tiene atrasos ni pendientes críticos.</Notice>}
    </section>
  );
}

export function Management() {
  const [days, setDays] = useState<"7" | "30" | "90">("30");
  return (
    <>
      <PageHead icon="gauge" title="Indicadores">Cómo va cada área y dónde está cada pedido.</PageHead>
      <Remote<ApiSummary> path={`/management/summary?days=${days}`}>
        {(s) => (
          <>
            <Attention summary={s} />
            <section className="stack">
              <h2>Por área</h2>
              <div className="row"><Segmented label="Plazo de Calidad y Despacho" value={days} onChange={setDays} options={[{ value: "7", label: "7 días" }, { value: "30", label: "30 días" }, { value: "90", label: "90 días" }]} /><p className="muted">El plazo cuenta para lo revisado y lo entregado. Lo demás es lo de ahora.</p></div>
              <ul className="cards">
                {areas(s).map((a) => (
                  <li key={a.title} className="card stack">
                    <div className="card-head"><h3 className="area-title"><Sign icon={a.icon} />{a.title}</h3><Link className="link" href={a.href}>{a.go}</Link></div>
                    <dl className="kpis">
                      {a.figures.map((f) => <div key={f.label}><dt>{f.label}</dt><dd className={f.bad ? "bad-text" : undefined}>{f.value}</dd>{f.part === undefined ? null : <dd className="note"><Bar value={f.part} /></dd>}<dd className="note">{f.note}</dd></div>)}
                    </dl>
                  </li>
                ))}
              </ul>
            </section>
            <section className="stack">
              <h2>Pedidos por entregar</h2>
              <DataTable caption="Pedidos por entregar" rows={s.orders.map((o) => ({ ...o, id: o.order }))} empty="Todos los pedidos están entregados." bad={(o) => o.late} columns={[
                { label: "Pedido", cell: (o) => <>{o.order}{o.customer ? `, ${o.customer}` : ""}</> },
                { label: "Fecha", cell: (o) => <>{shortDate(o.commercial)} {o.late ? <Pill tone="bad" text="Vencido" /> : null}</> },
                { label: "Unidades", num: true, cell: (o) => o.units },
                ...(["stored", "approved", "delivered"] as const).map((key) => ({
                  label: { stored: "En almacén o entregado", approved: "Aprobado", delivered: "Entregado al cliente" }[key],
                  cell: (o: ApiSummary["orders"][number]) => <span className="bar-text units"><Bar value={o[key] / o.units} tone={o[key] >= o.units ? "ok" : "idle"} /><span>{o[key]} de {o.units}</span></span>,
                })),
              ]} />
            </section>
          </>
        )}
      </Remote>
    </>
  );
}
