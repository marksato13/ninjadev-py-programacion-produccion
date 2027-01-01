"use client";

import { useEffect, useState, type CSSProperties, type ReactNode } from "react";

import { percent } from "@/lib/format";
import type { Load, Status, Tone } from "@/lib/plan";
import { areaOf, FAMILIES } from "@/lib/reference";
import type { Opp } from "@/lib/types";

import { Icon, type IconName } from "./icon";

/** El icono de cada pantalla: el mismo en el menú, el inicio y su cabecera. */
export const Sign = ({ icon }: { icon: IconName }) => <span className="sign" aria-hidden="true"><Icon name={icon} size={28} /></span>;

export function PageHead({ title, icon, children, actions }: { title: string; icon: IconName; children?: ReactNode; actions?: ReactNode }) {
  return (
    <header className="page-head">
      <div className="page-title">
        <Sign icon={icon} />
        <div>
          <h1>{title}</h1>
          {children ? <p>{children}</p> : null}
        </div>
      </div>
      {actions ? <div className="row">{actions}</div> : null}
    </header>
  );
}

export const Pill = ({ tone, text }: Status) => <span className={`pill ${tone}`}>{text}</span>;

const MARK: Record<Tone, IconName> = { ok: "done", warn: "warning", bad: "warning", idle: "info", hold: "info" };

export function Notice({ tone, title, live, children, actions }: { tone: Tone; title?: string; live?: boolean; children?: ReactNode; actions?: ReactNode }) {
  return (
    <div className={`notice ${tone}`} role={live ? "alert" : undefined}>
      <span className="notice-mark" aria-hidden="true"><Icon name={MARK[tone]} size={26} /></span>
      <div className="notice-body">
        {title ? <h2>{title}</h2> : null}
        <div>{children}</div>
      </div>
      {actions ? <div className="row">{actions}</div> : null}
    </div>
  );
}

export const Swatch = ({ color }: { color: string }) => <span className="swatch" style={{ background: color }} aria-hidden="true" />;

export const Ghost = () => (
  <div className="stack wide-gap" role="status">
    <span className="sr">Cargando la pantalla</span>
    <div className="ghost title" /><div className="ghost" /><div className="ghost tall" />
  </div>
);

/** Barra de proporción. El dato va siempre escrito al lado. */
export function Bar({ value, tone = "idle", mark }: { value: number; tone?: Tone; mark?: number }) {
  const style = { "--fill": Math.min(1, Math.max(0, value)) } as CSSProperties;
  return (
    <span className={`bar ${tone}`} aria-hidden="true">
      <i style={style} />
      {mark !== undefined ? <b style={{ insetInlineStart: `${Math.min(1, mark) * 100}%` }} /> : null}
    </span>
  );
}

export const loadTone = (load: Load): Tone => (load.over > 0 ? "bad" : load.ratio > 0.85 ? "warn" : "ok");
export const loadText = (load: Load) => (Number.isFinite(load.ratio) ? percent(load.ratio) : "Sin personal");

export function Route({ opp, step }: { opp: Opp; step: number }) {
  return (
    <ol className="route" aria-label="Ruta por áreas">
      {FAMILIES[opp.family].route.map((area, i) => (
        <li key={area} className={i < step ? "done" : i === step ? "current" : undefined} aria-current={i === step ? "step" : undefined}>
          {areaOf(area).name}
        </li>
      ))}
    </ol>
  );
}

export function Segmented<T extends string | number>({ label, value, options, onChange }: {
  label: string; value: T; options: { value: T; label: ReactNode }[]; onChange: (value: T) => void;
}) {
  return (
    <div className="segmented" role="group" aria-label={label}>
      {options.map((option) => (
        <button key={option.value} type="button" aria-pressed={option.value === value} onClick={() => onChange(option.value)}>{option.label}</button>
      ))}
    </div>
  );
}

/** En el teléfono el contenido largo queda plegado detrás de un botón; en pantallas anchas se ve siempre. */
export function Fold({ label, children }: { label: string; children: ReactNode }) {
  const [open, setOpen] = useState(false);
  return (
    <div className={`fold${open ? " open" : ""}`}>
      <button type="button" className="btn fold-btn" aria-expanded={open} onClick={() => setOpen(!open)}>{label}<Icon name="right" /></button>
      <div className="fold-body">{children}</div>
    </div>
  );
}

export const Empty = ({ children }: { children: ReactNode }) => <p className="empty">{children}</p>;

export function download(name: string, file: Blob) {
  const url = URL.createObjectURL(file);
  const link = document.createElement("a");
  link.href = url;
  link.download = name;
  link.click();
  URL.revokeObjectURL(url);
}

type ModalProps = {
  title: string;
  kind?: "center" | "side" | "drawer";
  onClose: () => void;
  children: (close: () => void) => ReactNode;
};

/** Se monta abierto. Cerrar pasa siempre por el diálogo nativo para que el foco vuelva a donde estaba. */
export function Modal({ title, kind = "center", onClose, children }: ModalProps) {
  const [dialog, setDialog] = useState<HTMLDialogElement | null>(null);
  useEffect(() => {
    if (!dialog || dialog.open) return;
    dialog.showModal();
    /* React no escribe el atributo autofocus, y sin él el diálogo enfoca el botón de cerrar. */
    dialog.querySelector<HTMLElement>("[data-focus]")?.focus();
  }, [dialog]);
  const close = () => dialog?.close();
  return (
    <dialog
      ref={setDialog} className={`modal ${kind}`} aria-label={title} onClose={onClose}
      onPointerDown={(e) => { if (e.target === e.currentTarget) close(); }}
    >
      <div className="modal-body">
        <div className="modal-head">
          <h2>{title}</h2>
          <button type="button" className="icon-btn" aria-label="Cerrar" onClick={close}><Icon name="close" /></button>
        </div>
        {children(close)}
      </div>
    </dialog>
  );
}
