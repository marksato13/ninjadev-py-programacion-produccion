"use client";

import { useId, useState, type FormEvent, type ReactNode } from "react";

import { useRemote } from "./store";
import { Empty, Ghost, Modal, Notice } from "./ui";

/** Lee del servidor y enseña la carga, el fallo o los datos. */
export function Remote<T>({ path, children }: { path: string; children: (data: T) => ReactNode }) {
  const { data, error } = useRemote<T>(path);
  if (!data) return error ? <Notice tone="bad" title="No se pudo cargar" live><p>{error}</p></Notice> : <Ghost />;
  return <>{error ? <Notice tone="warn" live><p>{error} Lo que ves puede no estar al día.</p></Notice> : null}{children(data)}</>;
}

/* ---------- Tablas ---------- */

export type Column<T> = { label: string; cell: (row: T) => ReactNode; num?: boolean; wide?: boolean };

/** La primera columna nombra la fila. Las de rótulo vacío son acciones. En pantallas angostas cada fila es una ficha. */
export function DataTable<T extends { id: number | string }>({ caption, rows, columns, empty, bad }: {
  caption: string; rows: T[]; columns: Column<T>[]; empty: ReactNode; bad?: (row: T) => boolean;
}) {
  if (!rows.length) return <Empty>{empty}</Empty>;
  const [first, ...rest] = columns;
  return (
    <div className="card table-card"><div className="table-wrap"><table className="table">
      <caption className="sr">{caption}</caption>
      <thead><tr>{columns.map((c, i) => <th key={i} scope="col" className={c.num ? "num" : undefined}>{c.label || <span className="sr">Acciones</span>}</th>)}</tr></thead>
      <tbody>
        {rows.map((row) => (
          <tr key={row.id} className={bad?.(row) ? "row-bad" : undefined}>
            <th scope="row">{first.cell(row)}</th>
            {rest.map((c, i) => <td key={i} data-label={c.label || undefined} className={[c.num && "num", c.wide && "wide"].filter(Boolean).join(" ") || undefined}>{c.cell(row)}</td>)}
          </tr>
        ))}
      </tbody>
    </table></div></div>
  );
}

/* ---------- Formularios ---------- */

export type Values = Record<string, string>;
export type Field = {
  name: string; label: string; kind?: "text" | "area" | "number" | "date" | "select" | "check" | "email" | "tel";
  options?: { value: string; label: string }[];
  optional?: boolean; help?: string; max?: number; min?: number; step?: number; rows?: number; span?: boolean; value?: string;
  /** Con esto el campo solo aparece, y solo se exige, cuando hace falta. */
  when?: (values: Values) => boolean;
};

export const YES = "si";

function problem(field: Field, value: string): string {
  if (!value.trim()) return field.optional || field.kind === "check" ? "" : field.kind === "select" ? "Elige una opción." : "Este dato falta.";
  if (field.kind !== "number") return "";
  const number = Number(value);
  if (!Number.isFinite(number)) return "Escribe un número.";
  if (field.min !== undefined && number < field.min) return `El mínimo es ${field.min}.`;
  if (field.max !== undefined && number > field.max) return `El máximo es ${field.max}.`;
  return field.step === undefined && !Number.isInteger(number) ? "Escribe un número entero." : "";
}

/** Diálogo con un formulario. `onSave` recibe los textos ya recortados y dice si quedó guardado. */
export function FormDialog({ title, intro, fields, submit, onSave, onClose, children }: {
  title: string; intro?: ReactNode; fields: Field[]; submit: string; onSave: (values: Values) => Promise<boolean>; onClose: () => void; children?: (values: Values) => ReactNode;
}) {
  const id = useId();
  const [values, setValues] = useState<Values>(() => Object.fromEntries(fields.map((f) => [f.name, f.value ?? ""])));
  const [tried, setTried] = useState(false);
  const [saving, setSaving] = useState(false);
  const shown = fields.filter((f) => !f.when || f.when(values));
  const wrong = Object.fromEntries(shown.map((f) => [f.name, problem(f, values[f.name] ?? "")]));
  return (
    <Modal title={title} onClose={onClose}>
      {(close) => {
        const save = async (event: FormEvent) => {
          event.preventDefault();
          setTried(true);
          const first = shown.find((f) => wrong[f.name]);
          if (first) return document.getElementById(`${id}-${first.name}`)?.focus();
          setSaving(true);
          const saved = await onSave(Object.fromEntries(shown.map((f) => [f.name, (values[f.name] ?? "").trim()])));
          setSaving(false);
          if (saved) close();
        };
        return (
          <form className="stack" noValidate onSubmit={save}>
            {intro}
            <div className="form-grid flush">
              {shown.map((f, i) => {
                const key = `${id}-${f.name}`;
                const set = (value: string) => setValues((old) => ({ ...old, [f.name]: value }));
                const error = tried ? wrong[f.name] : "";
                const common = { id: key, value: values[f.name] ?? "", "data-focus": i === 0 ? true : undefined, "aria-invalid": error ? true : undefined, "aria-describedby": error ? `${key}-error` : f.help ? `${key}-help` : undefined };
                if (f.kind === "check") return <label key={key} className="check span-all"><input id={key} type="checkbox" checked={values[f.name] === YES} onChange={(e) => set(e.target.checked ? YES : "")} />{f.label}</label>;
                return (
                  <div key={key} className={`field${f.span || f.kind === "area" ? " span-all" : ""}`}>
                    <label htmlFor={key}>{f.label}{f.optional ? " (opcional)" : ""}</label>
                    {f.kind === "area" ? <textarea {...common} className="prose" rows={f.rows ?? 4} maxLength={f.max} onChange={(e) => set(e.target.value)} />
                      : f.kind === "select" ? <select {...common} onChange={(e) => set(e.target.value)}>{f.options!.some((o) => o.value === "") ? null : <option value="" disabled>Elige</option>}{f.options!.map((o) => <option key={o.value} value={o.value}>{o.label}</option>)}</select>
                      : f.kind === "number" ? <input {...common} type="number" inputMode="decimal" min={f.min} max={f.max} step={f.step ?? 1} onChange={(e) => set(e.target.value)} />
                      : <input {...common} type={f.kind ?? "text"} maxLength={f.max} autoComplete="off" onChange={(e) => set(e.target.value)} />}
                    {error ? <p className="error" id={`${key}-error`} role="alert">{error}</p> : f.help ? <p className="hint" id={`${key}-help`}>{f.help}</p> : null}
                  </div>
                );
              })}
            </div>
            {children?.(values)}
            <div className="row end"><button type="button" className="btn" onClick={close}>Cancelar</button><button className="btn primary" disabled={saving}>{submit}</button></div>
          </form>
        );
      }}
    </Modal>
  );
}
