"use client";

import { useId, useState, type FormEvent, type ReactNode } from "react";

import { Icon } from "./icon";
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
  /** `id` de un `datalist` con sugerencias. */
  list?: string;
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

function Control({ id, field: f, value, error, focus, onChange }: { id: string; field: Field; value: string; error: string; focus?: boolean; onChange: (value: string) => void }) {
  const common = { id, value, "data-focus": focus || undefined, "aria-invalid": error ? true : undefined, "aria-describedby": error ? `${id}-error` : f.help ? `${id}-help` : undefined };
  if (f.kind === "check") return <label className="check span-all"><input id={id} type="checkbox" checked={value === YES} onChange={(e) => onChange(e.target.checked ? YES : "")} />{f.label}</label>;
  return (
    <div className={`field${f.span || f.kind === "area" ? " span-all" : ""}`}>
      <label htmlFor={id}>{f.label}{f.optional ? " (opcional)" : ""}</label>
      {f.kind === "area" ? <textarea {...common} className="prose" rows={f.rows ?? 4} maxLength={f.max} onChange={(e) => onChange(e.target.value)} />
        : f.kind === "select" ? <select {...common} onChange={(e) => onChange(e.target.value)}>{f.options!.some((o) => o.value === "") ? null : <option value="" disabled>Elige</option>}{f.options!.map((o) => <option key={o.value} value={o.value}>{o.label}</option>)}</select>
        : f.kind === "number" ? <input {...common} type="number" inputMode="decimal" min={f.min} max={f.max} step={f.step ?? 1} onChange={(e) => onChange(e.target.value)} />
        : <input {...common} type={f.kind ?? "text"} maxLength={f.max} list={f.list} autoComplete="off" onChange={(e) => onChange(e.target.value)} />}
      {error ? <p className="error" id={`${id}-error`} role="alert">{error}</p> : f.help ? <p className="hint" id={`${id}-help`}>{f.help}</p> : null}
    </div>
  );
}

export type Row = { key: number; values: Values };
export const newRows = (items: Values[]): Row[] => (items.length ? items : [{}]).map((values, key) => ({ key, values }));
export const rowsReady = (fields: Field[], rows: Row[]) => rows.every((r) => fields.every((f) => !problem(f, r.values[f.name] ?? "")));

/** Las líneas de un documento: una fila por producto o material. */
export function Rows({ title, fields, rows, onChange, tried, add }: { title: string; fields: Field[]; rows: Row[]; onChange: (rows: Row[]) => void; tried: boolean; add: string }) {
  const id = useId();
  return (
    <fieldset className="rows">
      <legend>{title}</legend>
      <ol className="lines">
        {rows.map((row, i) => (
          <li key={row.key}>
            {fields.map((f) => (
              <Control key={f.name} id={`${id}-${row.key}-${f.name}`} field={f} value={row.values[f.name] ?? ""} error={tried ? problem(f, row.values[f.name] ?? "") : ""}
                onChange={(value) => onChange(rows.map((r) => (r.key === row.key ? { ...r, values: { ...r.values, [f.name]: value } } : r)))} />
            ))}
            <button type="button" className="icon-btn" aria-label={`Quitar la línea ${i + 1}`} disabled={rows.length === 1} onClick={() => onChange(rows.filter((r) => r.key !== row.key))}><Icon name="trash" /></button>
          </li>
        ))}
      </ol>
      <button type="button" className="btn" onClick={() => onChange([...rows, { key: Math.max(...rows.map((r) => r.key)) + 1, values: {} }])}><Icon name="plus" />{add}</button>
    </fieldset>
  );
}

/** Diálogo con un formulario. `onSave` recibe los textos ya recortados y dice si quedó guardado. */
export function FormDialog({ title, intro, fields, submit, onSave, onClose, children, blocked = false }: {
  title: string; intro?: ReactNode; fields: Field[]; submit: string; onSave: (values: Values) => Promise<boolean>; onClose: () => void; children?: (values: Values, tried: boolean) => ReactNode;
  /** Lo que falta fuera de los campos, como las líneas de una cotización. */
  blocked?: boolean;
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
          if (blocked) return;
          setSaving(true);
          const saved = await onSave(Object.fromEntries(shown.map((f) => [f.name, (values[f.name] ?? "").trim()])));
          setSaving(false);
          if (saved) close();
        };
        return (
          <form className="stack" noValidate onSubmit={save}>
            {intro}
            <div className="form-grid flush">
              {shown.map((f, i) => (
                <Control key={f.name} id={`${id}-${f.name}`} field={f} focus={i === 0} value={values[f.name] ?? ""} error={tried ? wrong[f.name] : ""} onChange={(value) => setValues((old) => ({ ...old, [f.name]: value }))} />
              ))}
            </div>
            {children?.(values, tried)}
            <div className="row end"><button type="button" className="btn" onClick={close}>Cancelar</button><button className="btn primary" disabled={saving}>{submit}</button></div>
          </form>
        );
      }}
    </Modal>
  );
}
