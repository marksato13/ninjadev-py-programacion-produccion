"use client";

import { useState } from "react";

import type { ApiMachines, ApiMaintenance } from "@/lib/api";
import { moment, plural, shortDate } from "@/lib/format";
import { can } from "@/lib/roles";

import { DataTable, FormDialog, Remote, YES } from "../kit";
import { useShell } from "../shell";
import { commit, useRemote, useStatus } from "../store";
import { PageHead, Pill, Segmented } from "../ui";

type Machine = ApiMachines["machines"][number];
type Status = ApiMaintenance["status"];

const STATUS = {
  pendiente: { tone: "warn", text: "Pendiente" }, en_curso: { tone: "warn", text: "En trabajo" }, cerrada: { tone: "ok", text: "Terminada" }, anulada: { tone: "hold", text: "Anulada" },
} as const;
const isOpen = (o: ApiMaintenance) => o.status === "pendiente" || o.status === "en_curso";
const state = (m: Machine) =>
  !m.active ? { tone: "hold", text: "Inactiva" } as const : m.stopped ? { tone: "bad", text: "Parada" } as const
  : m.overdue ? { tone: "warn", text: "Le toca preventivo" } as const : { tone: "ok", text: "Funciona" } as const;

export function Maintenance() {
  const { user } = useShell();
  const fixes = can(user, "mantenimiento.editar");
  const [view, setView] = useState<"trabajos" | "cerrados" | "maquinas">("trabajos");
  const [opening, setOpening] = useState<{ machine: string; kind: "preventivo" | "correctivo" } | null>(null);
  return (
    <>
      <PageHead icon="wrench" title="Mantenimiento" actions={can(user, "mantenimiento.editar", "produccion.editar") ? <button type="button" className="btn primary" onClick={() => setOpening({ machine: "", kind: "correctivo" })}>Avisar de una falla</button> : null}>Máquinas paradas, trabajos por hacer y preventivos.</PageHead>
      <Segmented label="Qué ver" value={view} onChange={setView} options={[{ value: "trabajos", label: "Por hacer" }, { value: "cerrados", label: "Terminados" }, { value: "maquinas", label: "Máquinas" }]} />
      {view === "maquinas" ? <Machines fixes={fixes} onPlan={(code) => setOpening({ machine: code, kind: "preventivo" })} /> : <Work fixes={fixes} closed={view === "cerrados"} />}
      {opening ? <OrderForm {...opening} onClose={() => setOpening(null)} /> : null}
    </>
  );
}

function Work({ fixes, closed }: { fixes: boolean; closed: boolean }) {
  const [ending, setEnding] = useState<{ order: ApiMaintenance; status: Status } | null>(null);
  const move = (o: ApiMaintenance, status: Status, message: string, solution = "") => commit({ method: "PUT", path: `/maintenance/orders/${o.id}/status`, body: { status, solution }, message, undoable: false });
  return (
    <Remote<ApiMaintenance[]> path="/maintenance/orders">
      {(all) => (
        <>
          <DataTable caption={closed ? "Trabajos terminados" : "Trabajos por hacer"} rows={all.filter((o) => isOpen(o) !== closed)} empty={closed ? "Todavía no se terminó ninguno." : "Nada por hacer: ninguna falla ni preventivo abierto."} bad={(o) => o.late || (o.stops && isOpen(o))} columns={[
            { label: "Trabajo", cell: (o) => <>{o.number}, {o.machine_name}</> },
            { label: "Tipo", cell: (o) => (o.kind === "correctivo" ? "Falla" : "Preventivo") },
            { label: "Qué pasa", wide: true, cell: (o) => <>{o.problem}<br /><span className="muted">{o.opened_by}, {moment(o.opened_at)}</span>{o.solution ? <><br />{o.status === "anulada" ? "Se anuló: " : ""}{o.solution}</> : null}</> },
            { label: "Fecha", cell: (o) => shortDate(o.planned_on) },
            { label: "Estado", cell: (o) => <div className="row"><Pill {...(o.late ? { tone: "bad", text: "Atrasado" } as const : STATUS[o.status])} />{o.stops && isOpen(o) ? <Pill tone="bad" text="Máquina parada" /> : null}</div> },
            ...(fixes && !closed ? [{ label: "", cell: (o: ApiMaintenance) => (
              <div className="row">
                {o.status === "pendiente" ? <button type="button" className="btn small" onClick={() => void move(o, "en_curso", `${o.number} en trabajo.`)}>Empezar<span className="sr"> {o.number}</span></button> : null}
                <button type="button" className="btn small" onClick={() => setEnding({ order: o, status: "cerrada" })}>Terminar<span className="sr"> {o.number}</span></button>
                <button type="button" className="btn small quiet" onClick={() => setEnding({ order: o, status: "anulada" })}>Anular<span className="sr"> {o.number}</span></button>
              </div>
            ) }] : []),
          ]} />
          {ending ? <FormDialog title={`${ending.status === "cerrada" ? "Terminar" : "Anular"} ${ending.order.number}`} submit={ending.status === "cerrada" ? "Terminar trabajo" : "Anular trabajo"} onClose={() => setEnding(null)}
            intro={<p>{ending.order.machine_name}: {ending.order.problem}</p>} fields={[{ name: "solution", label: ending.status === "cerrada" ? "Qué se hizo" : "Por qué", kind: "area", rows: 3, max: 500 }]}
            onSave={(v) => move(ending.order, ending.status, `${ending.order.number} ${ending.status}.`, v.solution)} /> : null}
        </>
      )}
    </Remote>
  );
}

function OrderForm({ machine, kind, onClose }: { machine: string; kind: "preventivo" | "correctivo"; onClose: () => void }) {
  const today = useStatus()!.day;
  const machines = useRemote<ApiMachines>("/maintenance/machines").data?.machines;
  if (!machines) return null;
  const chosen = machines.find((m) => m.code === machine);
  const failure = kind === "correctivo";
  return (
    <FormDialog title={failure ? "Avisar de una falla" : `Programar preventivo de ${machine}`} submit={failure ? "Enviar aviso" : "Programar preventivo"} onClose={onClose}
      fields={[
        ...(chosen ? [] : [{ name: "machine", label: "Máquina", kind: "select" as const, span: true, options: machines.filter((m) => m.active).map((m) => ({ value: String(m.id), label: `${m.code}, ${m.name}` })) }]),
        { name: "problem", label: failure ? "Qué le pasa" : "Qué hay que hacer", kind: "area", rows: 3, max: 500 },
        { name: "planned_on", label: failure ? "Para cuándo se necesita" : "Cuándo se hace", kind: "date", value: today },
        { name: "stops", label: failure ? "La máquina no se puede usar" : "La máquina para mientras se hace", kind: "check" },
      ]}
      onSave={(v) => commit({ path: "/maintenance/orders", body: { machine: chosen?.id ?? Number(v.machine), kind, problem: v.problem, planned_on: v.planned_on, stops: v.stops === YES }, message: failure ? "Aviso enviado a Mantenimiento." : `Preventivo de ${machine} programado.`, undoable: false })} />
  );
}

function Machines({ fixes, onPlan }: { fixes: boolean; onPlan: (code: string) => void }) {
  const [editing, setEditing] = useState<Machine | "new" | null>(null);
  const item = editing === "new" ? null : editing;
  return (
    <Remote<ApiMachines> path="/maintenance/machines">
      {({ areas, machines }) => (
        <section className="stack">
          {fixes ? <div className="row"><button type="button" className="btn" onClick={() => setEditing("new")}>Añadir máquina</button></div> : null}
          <DataTable caption="Máquinas" rows={machines} empty="Todavía no hay máquinas." bad={(m) => m.stopped && m.active} columns={[
            { label: "Máquina", cell: (m) => <>{m.code}, {m.name}</> },
            { label: "Área", cell: (m) => m.area_name ?? "Sin área" },
            { label: "Próximo preventivo", cell: (m) => (m.planned ? `Programado: ${m.planned}` : m.due_on ? shortDate(m.due_on) : "No se programa") },
            { label: "Estado", cell: (m) => <Pill {...state(m)} /> },
            ...(fixes ? [{ label: "", cell: (m: Machine) => (
              <div className="row">
                {m.active && !m.planned ? <button type="button" className="btn small" onClick={() => onPlan(m.code)}>Programar preventivo<span className="sr"> de {m.code}</span></button> : null}
                <button type="button" className="btn small quiet" onClick={() => setEditing(m)}>Corregir<span className="sr"> {m.code}</span></button>
              </div>
            ) }] : []),
          ]} />
          {editing ? <FormDialog title={item ? `Corregir ${item.code}` : "Añadir máquina"} submit={item ? "Guardar cambios" : "Añadir máquina"} onClose={() => setEditing(null)}
            fields={[
              { name: "code", label: "Código", max: 40, value: item?.code },
              { name: "area", label: "Área", kind: "select", optional: true, value: item?.area ?? "", options: [{ value: "", label: "Ninguna" }, ...areas.map((a) => ({ value: a.code, label: a.name }))] },
              { name: "name", label: "Nombre", max: 120, span: true, value: item?.name },
              { name: "every_days", label: "Preventivo cada cuántos días", kind: "number", min: 1, max: 3650, optional: true, help: item?.every_days ? `Ahora, cada ${plural(item.every_days, "día")}.` : "Vacío es que no se programa.", value: item?.every_days ? String(item.every_days) : "" },
              ...(item ? [{ name: "active", label: "Se sigue usando", kind: "check" as const, value: item.active ? YES : "" }] : []),
            ]}
            onSave={(v) => commit({ method: item ? "PUT" : "POST", path: item ? `/maintenance/machines/${item.id}` : "/maintenance/machines", body: { code: v.code, name: v.name, area: v.area || null, every_days: v.every_days ? Number(v.every_days) : null, active: !item || v.active === YES }, message: `${v.code}: guardado.`, undoable: false })} /> : null}
        </section>
      )}
    </Remote>
  );
}
