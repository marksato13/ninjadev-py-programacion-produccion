"use client";

import { useState } from "react";

import type { ApiArticle, ApiContent, ApiProduct } from "@/lib/api";
import { DRAWINGS } from "@/lib/drawings";
import { fold } from "@/lib/portal";
import { longDate } from "@/lib/site";

import { DataTable, FormDialog, Remote, YES, type Field } from "../kit";
import { Drawing } from "../site/drawing";
import { commit, useStatus } from "../store";
import { PageHead, Pill, Segmented } from "../ui";

const drawingField = (value?: string): Field => ({ name: "drawing", label: "Dibujo", kind: "select", value: value ?? "preventiva", options: Object.entries(DRAWINGS).map(([v, label]) => ({ value: v, label })) });
const Preview = ({ name }: { name: string }) => <div className="drawing-preview"><Drawing name={name} /></div>;

export function SiteEditor() {
  const [view, setView] = useState<"productos" | "articulos">("productos");
  return (
    <>
      <PageHead icon="globe" title="Web pública" actions={<a className="btn" href="/" target="_blank" rel="noreferrer">Ver la web en otra pestaña</a>}>Lo que guardes aquí se ve en la web al momento.</PageHead>
      <Segmented label="Contenido" value={view} onChange={setView} options={[{ value: "productos", label: "Productos" }, { value: "articulos", label: "Artículos" }]} />
      <Remote<ApiContent> path="/web">{(data) => (view === "productos" ? <Products data={data} /> : <Articles items={data.articles} />)}</Remote>
    </>
  );
}

function Products({ data }: { data: ApiContent }) {
  const [text, setText] = useState("");
  const [editing, setEditing] = useState<ApiProduct | "new" | null>(null);
  const words = fold(text).trim().split(/\s+/);
  const rows = data.products.filter((p) => words.every((w) => fold(`${p.name} ${p.category.name}`).includes(w)));
  const item = editing === "new" ? null : editing;
  return (
    <section className="stack">
      <div className="card toolbar">
        <div className="field grow"><label htmlFor="we-text">Buscar producto</label><input id="we-text" type="search" autoComplete="off" value={text} onChange={(e) => setText(e.target.value)} /></div>
        <button type="button" className="btn primary" onClick={() => setEditing("new")}>Añadir producto</button>
      </div>
      <DataTable caption="Productos de la web" rows={rows} empty="Ningún producto coincide." columns={[
        { label: "Producto", cell: (p) => p.name },
        { label: "Categoría", cell: (p) => p.category.name },
        { label: "En la web", cell: (p) => <Pill tone={p.published ? "ok" : "hold"} text={p.published ? "Publicado" : "Oculto"} /> },
        { label: "", cell: (p) => <button type="button" className="btn small" onClick={() => setEditing(p)}>Corregir<span className="sr"> {p.name}</span></button> },
      ]} />
      {editing ? (
        <FormDialog
          title={item ? "Corregir producto" : "Añadir producto"} submit={item ? "Guardar cambios" : "Añadir producto"} onClose={() => setEditing(null)}
          fields={[
            { name: "name", label: "Nombre", max: 120, value: item?.name, span: true },
            { name: "category", label: "Categoría", kind: "select", value: item?.category.code, options: data.categories.map((c) => ({ value: c.code, label: c.name })) },
            drawingField(item?.drawing),
            { name: "summary", label: "Resumen, una frase", max: 200, value: item?.summary, span: true },
            { name: "detail", label: "Descripción", kind: "area", max: 2000, rows: 5, value: item?.detail },
            { name: "uses", label: "Dónde se usa, uno por línea", kind: "area", rows: 3, optional: true, value: item?.uses.join("\n") },
            { name: "published", label: "Mostrar en la web", kind: "check", value: item?.published === false ? "" : YES },
          ]}
          onSave={({ uses, published, ...v }) => commit({
            method: item ? "PUT" : "POST", path: item ? `/web/products/${item.id}` : "/web/products", undoable: false, message: `${v.name}: guardado en la web.`,
            body: { ...v, uses: uses.split("\n").map((u) => u.trim()).filter(Boolean), published: published === YES },
          })}
        >{(v) => <Preview name={v.drawing} />}</FormDialog>
      ) : null}
    </section>
  );
}

function Articles({ items }: { items: ApiArticle[] }) {
  const today = useStatus()!.day;
  const [editing, setEditing] = useState<ApiArticle | "new" | null>(null);
  const [removing, setRemoving] = useState<ApiArticle | null>(null);
  const item = editing === "new" ? null : editing;
  const state = (a: ApiArticle) => (!a.published_on ? <Pill tone="hold" text="Borrador" /> : a.published_on > today ? <Pill tone="warn" text={`Sale el ${longDate(a.published_on)}`} /> : <Pill tone="ok" text={longDate(a.published_on)} />);
  return (
    <section className="stack">
      <div className="row end"><button type="button" className="btn primary" onClick={() => setEditing("new")}>Escribir artículo</button></div>
      <DataTable caption="Artículos del blog" rows={items} empty="Todavía no hay artículos." columns={[
        { label: "Artículo", cell: (a) => a.title },
        { label: "Publicación", cell: state },
        { label: "", cell: (a) => <div className="row nowrap"><button type="button" className="btn small" onClick={() => setEditing(a)}>Corregir<span className="sr"> {a.title}</span></button><button type="button" className="btn small quiet" onClick={() => setRemoving(a)}>Eliminar<span className="sr"> {a.title}</span></button></div> },
      ]} />
      {editing ? (
        <FormDialog
          title={item ? "Corregir artículo" : "Escribir artículo"} submit="Guardar artículo" onClose={() => setEditing(null)}
          fields={[
            { name: "title", label: "Título", max: 160, value: item?.title, span: true },
            { name: "published_on", label: "Fecha de publicación", kind: "date", optional: true, value: item?.published_on ?? "", help: "Sin fecha queda como borrador." },
            drawingField(item?.drawing),
            { name: "summary", label: "Resumen", max: 300, value: item?.summary, span: true },
            { name: "body", label: "Texto", kind: "area", rows: 12, max: 20000, value: item?.body, help: "Deja una línea en blanco entre párrafos. Empieza con ## para un subtítulo." },
          ]}
          onSave={(v) => commit({ method: item ? "PUT" : "POST", path: item ? `/web/articles/${item.id}` : "/web/articles", undoable: false, message: `«${v.title}» guardado.`, body: { ...v, published_on: v.published_on || null } })}
        >{(v) => <Preview name={v.drawing} />}</FormDialog>
      ) : null}
      {removing ? (
        <FormDialog title="Eliminar artículo" submit="Eliminar para siempre" fields={[]} onClose={() => setRemoving(null)} intro={<p>«{removing.title}» deja de verse en la web y no se puede recuperar.</p>}
          onSave={() => commit({ method: "DELETE", path: `/web/articles/${removing.id}`, undoable: false, message: `«${removing.title}» eliminado.` })} />
      ) : null}
    </section>
  );
}
