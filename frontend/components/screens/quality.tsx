"use client";

import { useState } from "react";

import type { ApiChecklist, ApiInspection, ApiIssue, ApiQualityLine } from "@/lib/api";
import { moment, plural } from "@/lib/format";
import { can } from "@/lib/roles";

import { DataTable, FormDialog, Remote, YES, type Field } from "../kit";
import { useShell } from "../shell";
import { commit, useRemote } from "../store";
import { PageHead, Pill, Segmented } from "../ui";

const OUTCOME = {
  reparado: { tone: "ok", text: "Reparado" }, aceptado: { tone: "ok", text: "Aceptado así" }, descartado: { tone: "hold", text: "Descartado" },
} as const;
const units = (n: number) => plural(n, "unidad", "unidades");

export function Quality() {
  const { user } = useShell();
  const checks = can(user, "calidad.editar");
  const [view, setView] = useState<"revisar" | "problemas" | "hechas" | "lista">("revisar");
  const [line, setLine] = useState<string | null>(null);
  return (
    <>
      <PageHead icon="quality" title="Calidad" actions={checks ? <button type="button" className="btn primary" onClick={() => setLine("")}>Anotar inspección</button> : null}>Solo sale hacia el cliente lo que se aprueba aquí.</PageHead>
      <Segmented label="Qué ver" value={view} onChange={setView} options={[{ value: "revisar", label: "Por revisar" }, { value: "problemas", label: "No conformidades" }, { value: "hechas", label: "Inspecciones" }, { value: "lista", label: "Qué se revisa" }]} />
      {view === "revisar" ? <Pending onPick={checks ? setLine : null} /> : view === "problemas" ? <Issues edits={checks} /> : view === "hechas" ? <Done /> : <Checklist edits={checks} />}
      {line !== null ? <InspectionForm code={line} onClose={() => setLine(null)} /> : null}
    </>
  );
}

function Pending({ onPick }: { onPick: ((code: string) => void) | null }) {
  return (
    <Remote<ApiQualityLine[]> path="/quality/lines">
      {(all) => (
        <DataTable caption="O.P.P. por revisar" rows={all.filter((l) => l.status !== "pendiente" && (l.pending || l.open)).map((l) => ({ ...l, id: l.code }))} empty="No hay nada por revisar. Aquí aparece cada O.P.P. cuando empieza en producción." columns={[
          { label: "O.P.P.", cell: (l) => <>{l.code}, {l.product}</> },
          { label: "Pedido", cell: (l) => l.order },
          { label: "Son", num: true, cell: (l) => l.quantity },
          { label: "Aprobadas", num: true, cell: (l) => l.approved },
          { label: "Por revisar", num: true, cell: (l) => l.pending },
          { label: "Producción", cell: (l) => <Pill tone={l.status === "en_proceso" ? "warn" : "ok"} text={l.status === "en_proceso" ? "En proceso" : "Terminada"} /> },
          { label: "No conformes", cell: (l) => (l.open ? <Pill tone="bad" text={units(l.open)} /> : "Ninguna") },
          ...(onPick ? [{ label: "", cell: (l: ApiQualityLine) => l.pending ? <button type="button" className="btn small" onClick={() => onPick(l.code)}>Inspeccionar<span className="sr"> {l.code}</span></button> : null }] : []),
        ]} />
      )}
    </Remote>
  );
}

function InspectionForm({ code, onClose }: { code: string; onClose: () => void }) {
  const lines = useRemote<ApiQualityLine[]>("/quality/lines").data;
  const list = useRemote<ApiChecklist>("/quality/checklist").data;
  if (!lines || !list) return null;
  const open = lines.filter((l) => l.status !== "pendiente" && l.pending);
  const chosen = (v: Record<string, string>) => open.find((l) => l.code === v.line);
  const points = list.items.filter((c) => c.active);
  const fields: Field[] = [
    { name: "line", label: "O.P.P.", kind: "select", span: true, value: code, options: open.map((l) => ({ value: l.code, label: `${l.code}, ${l.product} (${l.pending} por revisar)` })) },
    { name: "quantity", label: "Unidades revisadas", kind: "number", min: 1, max: 999_999 },
    { name: "passed", label: "Unidades que pasan", kind: "number", min: 0, max: 999_999 },
    ...points.map((c): Field => ({ name: `c${c.id}`, label: c.text, kind: "select", options: [{ value: "si", label: "Cumple" }, { value: "no", label: "No cumple" }], when: (v) => { const l = chosen(v); return Boolean(l) && (c.family === null || c.family === l!.family); } })),
    { name: "problem", label: "Qué tienen las que no pasan", max: 300, span: true, when: (v) => v.passed !== "" && Number(v.passed) < Number(v.quantity) },
    { name: "note", label: "Nota", max: 300, optional: true, span: true },
  ];
  return (
    <FormDialog title="Anotar inspección" submit="Guardar inspección" onClose={onClose} fields={fields}
      onSave={(v) => commit({
        path: "/quality/inspections", undoable: false, message: `${v.line}: ${v.passed} de ${v.quantity} aprobadas.`,
        body: { line: v.line, quantity: Number(v.quantity), passed: Number(v.passed), problem: v.problem ?? "", note: v.note, results: points.filter((c) => v[`c${c.id}`]).map((c) => ({ item: c.id, ok: v[`c${c.id}`] === "si" })) },
      })} />
  );
}

function Issues({ edits }: { edits: boolean }) {
  const [closing, setClosing] = useState<ApiIssue | null>(null);
  return (
    <Remote<ApiIssue[]> path="/quality/issues">
      {(all) => (
        <>
          <DataTable caption="No conformidades" rows={all.toSorted((a, b) => Number(Boolean(a.outcome)) - Number(Boolean(b.outcome)))} empty="Ninguna unidad se ha rechazado." columns={[
            { label: "Número", cell: (n) => n.number },
            { label: "O.P.P.", cell: (n) => <>{n.line}, {n.product}</> },
            { label: "Unidades", num: true, cell: (n) => n.quantity },
            { label: "Qué pasó", wide: true, cell: (n) => <>{n.problem}<br /><span className="muted">{n.found_by}, {moment(n.found_at)}</span>{n.resolution ? <><br />{n.resolution}</> : null}</> },
            { label: "Estado", cell: (n) => <Pill {...(n.outcome ? OUTCOME[n.outcome] : { tone: "bad", text: "Por decidir" })} /> },
            ...(edits ? [{ label: "", cell: (n: ApiIssue) => n.outcome ? null : <button type="button" className="btn small" onClick={() => setClosing(n)}>Decidir<span className="sr"> {n.number}</span></button> }] : []),
          ]} />
          {closing ? <FormDialog title={`Decidir ${closing.number}`} submit="Cerrar no conformidad" onClose={() => setClosing(null)} intro={<p>{units(closing.quantity)} de {closing.line}: {closing.problem}</p>}
            fields={[
              { name: "outcome", label: "Qué se hizo con ellas", kind: "select", span: true, options: [{ value: "reparado", label: "Se repararon: se vuelven a revisar" }, { value: "aceptado", label: "Se aceptan así: cuentan como aprobadas" }, { value: "descartado", label: "Se descartan: hay que hacerlas de nuevo" }] },
              { name: "resolution", label: "Explicación", max: 300, span: true },
            ]}
            onSave={(v) => commit({ method: "PUT", path: `/quality/issues/${closing.id}/outcome`, body: v, message: `${closing.number} cerrada.`, undoable: false })} /> : null}
        </>
      )}
    </Remote>
  );
}

function Done() {
  return (
    <Remote<ApiInspection[]> path="/quality/inspections">
      {(all) => (
        <DataTable caption="Inspecciones" rows={all} empty="Todavía no hay inspecciones." columns={[
          { label: "O.P.P.", cell: (i) => <>{i.line}, {i.product}</> },
          { label: "Revisadas", num: true, cell: (i) => i.quantity },
          { label: "Aprobadas", num: true, cell: (i) => i.passed },
          { label: "Quién", cell: (i) => `${i.who}, ${moment(i.at)}` },
          { label: "Resultado", wide: true, cell: (i) => { const bad = i.results.filter((r) => !r.ok); return <>{bad.length ? `No cumple: ${bad.map((r) => r.text.toLowerCase()).join(", ")}. ${i.issue}` : i.results.length ? "Todo cumple" : "Sin lista de revisión"}{i.note ? <><br />{i.note}</> : null}</>; } },
        ]} />
      )}
    </Remote>
  );
}

function Checklist({ edits }: { edits: boolean }) {
  const [editing, setEditing] = useState<ApiChecklist["items"][number] | "new" | null>(null);
  const item = editing === "new" ? null : editing;
  return (
    <Remote<ApiChecklist> path="/quality/checklist">
      {({ families, items }) => (
        <section className="stack">
          {edits ? <div className="row"><button type="button" className="btn" onClick={() => setEditing("new")}>Añadir punto</button></div> : null}
          <DataTable caption="Qué se revisa" rows={items} empty="Todavía no hay puntos. Sin ellos, la inspección solo anota cantidades." columns={[
            { label: "Qué se revisa", cell: (c) => c.text },
            { label: "En qué productos", cell: (c) => c.family_name ?? "En todos" },
            { label: "Estado", cell: (c) => <Pill tone={c.active ? "ok" : "hold"} text={c.active ? "Se revisa" : "Ya no se revisa"} /> },
            ...(edits ? [{ label: "", cell: (c: ApiChecklist["items"][number]) => <button type="button" className="btn small" onClick={() => setEditing(c)}>Corregir<span className="sr"> {c.text}</span></button> }] : []),
          ]} />
          {editing ? <FormDialog title={item ? "Corregir punto" : "Añadir punto"} submit={item ? "Guardar cambios" : "Añadir punto"} onClose={() => setEditing(null)}
            intro={item ? <p>Las inspecciones ya hechas conservan el texto que tenían.</p> : null}
            fields={[
              { name: "text", label: "Qué se revisa", max: 160, span: true, value: item?.text },
              { name: "family", label: "En qué productos", kind: "select", value: item?.family ? String(item.family) : "", options: [{ value: "", label: "En todos" }, ...families.map((f) => ({ value: String(f.id), label: f.name }))], optional: true },
              ...(item ? [{ name: "active", label: "Se sigue revisando", kind: "check" as const, value: item.active ? YES : "" }] : []),
            ]}
            onSave={(v) => commit({ method: item ? "PUT" : "POST", path: item ? `/quality/checklist/${item.id}` : "/quality/checklist", body: { text: v.text, family: v.family ? Number(v.family) : null, active: !item || v.active === YES }, message: "Lista de revisión guardada.", undoable: false })} /> : null}
        </section>
      )}
    </Remote>
  );
}
