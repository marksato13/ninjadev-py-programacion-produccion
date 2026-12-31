/**
 * Asistente sin IA. Son dos pasos separados a propósito:
 *  1. `understand` convierte una frase en una orden de una lista cerrada (`Intent`). Hoy son reglas; el día que haya
 *     una IA, solo reemplaza este paso y solo recibe la frase, nunca los datos (docs/06-asistente.md).
 *  2. `reply` calcula la respuesta con el programa. Las cifras siempre salen de aquí.
 * Nada se guarda sin que una persona pulse el botón de `action` (RNF-01).
 */
import { DAYS, dayLabel, NEXT, nextName, NOW } from "./calendar.ts";
import { hours, index, percent, plural } from "./format.ts";
import { finishDay, loadOf, openWait, oppStatus, overdue, overloads, pctOf, slotLabel, spiStatus, tasksIn, weekScore } from "./plan.ts";
import { fold } from "./portal.ts";
import { areaOf, AREAS } from "./reference.ts";
import type { AreaId, Opp, Plan, Task, Wait } from "./types.ts";

export type Paper = "hoja" | "riesgos" | "semana";
export type Intent =
  | { kind: "ayuda" | "atender" | "esperas" | "semana" | "pedido-nuevo" | "nada" }
  | { kind: "orden"; opps: string[] }
  | { kind: "no-existe"; code: string }
  | { kind: "espacio"; area: AreaId | null }
  | { kind: "trabajo"; day: "hoy" | "siguiente"; area: AreaId | null }
  | { kind: "preparar"; paper: Paper }
  | { kind: "avance"; opp: string; pct: number; words: string; task?: string }
  | { kind: "avance-incompleto" }
  | { kind: "resolver"; opps: string[] };

export type Action = { label: string; done: string; undoable: boolean; send: { method: "POST" | "PUT"; path: string; body?: unknown } };
export type Reply = {
  text: string;
  items?: { title: string; text: string; opp?: string }[];
  links?: { label: string; href: string }[];
  /** Preguntas para seguir: se pulsan en vez de escribirlas. */
  next?: { label: string; intent: Intent }[];
  /** Lo que se guardaría. Espera a que la persona lo confirme. */
  actions?: Action[];
};

/* ---------- 1. De la frase a la orden ---------- */

const PAPERS: Record<Paper, string> = { hoja: "la hoja del día siguiente", riesgos: "el aviso de O.P.P. en riesgo", semana: "el resumen de la semana" };
const digits = (code: string) => /\d+$/.exec(code)?.[0] ?? "";

/** O.P.P. nombradas por su código, por el de su pedido o solo por su número. */
function named(text: string, plan: Plan): { opps: string[]; rest: string; unknown: string } {
  for (const [codes, of] of [[plan.opps.map((o) => o.id), (o: Opp) => o.id], [plan.orders.map((o) => o.id), (o: Opp) => o.order]] as const) {
    const code = codes.find((c) => new RegExp(`(^|[^a-z0-9])${fold(c).replace(/[^a-z0-9]+/g, "[^a-z0-9]*")}(?![a-z0-9])`).test(text));
    if (code) return { opps: plan.opps.filter((o) => of(o) === code).map((o) => o.id), rest: text.replace(new RegExp(fold(code).replace(/[^a-z0-9]+/g, "[^a-z0-9]*")), " "), unknown: "" };
  }
  const loose = /(?:^|[^a-z0-9])((?:opp|pv)?[\s.-]*(\d{4,}))(?!\d)/.exec(text);
  if (!loose) return { opps: [], rest: text, unknown: "" };
  const prefix = loose[1].slice(0, 2);
  const found = prefix === "pv" ? [] : plan.opps.filter((o) => digits(o.id) === loose[2]);
  const byOrder = found.length || prefix === "op" ? found : plan.opps.filter((o) => digits(o.order) === loose[2]);
  return { opps: byOrder.map((o) => o.id), rest: text.replace(loose[1], " "), unknown: byOrder.length ? "" : loose[1].trim().toUpperCase() };
}

function areaIn(text: string): AreaId | null {
  const words = (name: string) => fold(name).split(/[^a-z]+/).filter((w) => w.length > 3);
  /* Gana la que más palabras comparte: «carp. madera» y «carp. metálica» empiezan igual. */
  const best = AREAS.map((a) => ({ id: a.id, hits: words(a.name).filter((w) => text.includes(w)).length })).toSorted((a, b) => b.hits - a.hits);
  return best[0]?.hits && best[0].hits > (best[1]?.hits ?? 0) ? best[0].id : null;
}

export function understand(input: string, plan: Plan): Intent {
  const text = fold(input).trim();
  const has = (pattern: RegExp) => pattern.test(text);
  const { opps, rest, unknown } = named(text, plan);
  if (unknown) return { kind: "no-existe", code: unknown };

  const order = has(/\b(marca\w*|anota\w*|registra\w*|pon|ponle|actualiza\w*)\b/);
  const share = /(\d{1,3})\s*(?:%|por ?ciento)/.exec(rest) ?? (order ? /\b(?:al|a|en)\s+(\d{1,3})\b/.exec(rest) : null);
  /* «¿Está al 80 %?» pregunta; «80 % en corte» encarga. */
  if ((share && (order || !/[¿?]/.test(input))) || (order && has(/avance|terminad|hech[oa]|complet|list[oa]/))) {
    if (opps.length !== 1) return { kind: "avance-incompleto" };
    const words = rest.replace(share?.[0] ?? /(?!)/, " ").replace(/\b(marca\w*|anota\w*|registra\w*|pon|ponle|actualiza\w*|avance|terminad\w*|hech[oa]|complet\w*|list[oa]|como|que|esta|para|por|del?|la|las|los?|el|al?|en|y|opp)\b/g, " ").replace(/[^a-z0-9ñ]+/g, " ").trim();
    return { kind: "avance", opp: opps[0], pct: share ? Number(share[1]) : 100, words };
  }
  if (has(/\b(ya|cierra|cerrar|resolvi\w*|resuelt\w*)\b/) && has(/lleg|espera|material|resuel|resolvi/) && !has(/\b(no|aun|todavia)\b/)) return { kind: "resolver", opps };
  if (has(/\b(prepara\w*|genera\w*|rehaz|rehacer|arma\w*)\b/)) {
    if (has(/hoja/)) return { kind: "preparar", paper: "hoja" };
    if (has(/riesgo|aviso/)) return { kind: "preparar", paper: "riesgos" };
    if (has(/resumen|semana/)) return { kind: "preparar", paper: "semana" };
  }
  if (opps.length) return { kind: "orden", opps };
  if (has(/(registra\w*|nuevo|crear?|ingresa\w*) .*pedido|pedido nuevo/)) return { kind: "pedido-nuevo" };
  if (has(/espacio|libre|capacidad|cabe|hueco|disponib/)) return { kind: "espacio", area: areaIn(text) };
  if (has(/espera|material|parad[oa]|detenid|falta/)) return { kind: "esperas" };
  if (has(/atras|riesgo|tarde|atender|problema|urgente|pendiente|prioridad/)) return { kind: "atender" };
  if (has(/cumplimiento|resumen|semana|como vamos|spi|avance/)) return { kind: "semana" };
  const area = areaIn(text);
  if (has(/manana|siguiente|proximo/)) return { kind: "trabajo", day: "siguiente", area };
  if (area || has(/\bhoy\b|trabajo|toca/)) return { kind: "trabajo", day: "hoy", area };
  if (has(/ayuda|puedes|haces|hola|buen[oa]s/)) return { kind: "ayuda" };
  return { kind: "nada" };
}

/* ---------- 2. De la orden a la respuesta ---------- */

export const STARTERS: { label: string; intent: Intent }[] = [
  { label: "¿Qué hay que atender?", intent: { kind: "atender" } },
  { label: "¿Dónde hay espacio?", intent: { kind: "espacio", area: null } },
  { label: "¿Qué está en espera?", intent: { kind: "esperas" } },
  { label: "¿Cómo va la semana?", intent: { kind: "semana" } },
  { label: "Preparar la hoja", intent: { kind: "preparar", paper: "hoja" } },
];

const EXAMPLES = "Por ejemplo: «¿cuándo termina OPP-0208?», «anota 80 % en corte de OPP-0205» o «ya llegó el material de OPP-0210».";
const dateOf = (iso: string) => `${Number(iso.slice(8))}/${iso.slice(5, 7)}`;
const taskName = (t: Task) => [t.name, t.lot].filter(Boolean).join(", ");

function closing(plan: Plan, wait: Wait): Action {
  const task = plan.tasks.find((t) => t.id === wait.task)!;
  return {
    label: `Cerrar la espera de ${task.opp}, ${taskName(task)}`, done: "Espera cerrada.", undoable: true,
    send: { method: "POST", path: `/waits/${wait.id}/close` },
  };
}

function waiting(plan: Plan, opps?: string[]) {
  return plan.waits.flatMap((wait) => {
    const task = plan.tasks.find((t) => t.id === wait.task);
    return wait.closed === null && task && (!opps?.length || opps.includes(task.opp)) ? [{ wait, task }] : [];
  });
}
const waitItems = (list: ReturnType<typeof waiting>) =>
  list.map(({ wait, task }) => ({ title: `${task.opp}, ${taskName(task)}`, text: `${wait.reason}${wait.detail ? ` (${wait.detail})` : ""}. Se espera para el ${dateOf(wait.until)}.`, opp: task.opp }));

function progress(plan: Plan, intent: Extract<Intent, { kind: "avance" }>): Reply {
  if (intent.pct > 100) return { text: "El avance va de 0 a 100 %. Escríbelo otra vez con un número en ese rango." };
  const own = plan.tasks.filter((t) => t.opp === intent.opp);
  const words = intent.words.split(" ").filter((w) => w.length > 2);
  const chosen = intent.task ? own.filter((t) => t.id === intent.task) : own.filter((t) => pctOf(plan, t.id) < 100 && words.every((w) => fold(taskName(t)).includes(w)));
  if (!own.length) return { text: `${intent.opp} no tiene actividades en el programa que se ve.` };
  if (!chosen.length) return { text: `No encuentro en ${intent.opp} una actividad sin terminar que coincida con «${intent.words}».`, next: [{ label: `Ver ${intent.opp}`, intent: { kind: "orden", opps: [intent.opp] } }] };
  if (chosen.length > 1) {
    return {
      text: `${intent.opp} tiene varias actividades que coinciden. ¿En cuál anoto ${intent.pct} %?`,
      next: chosen.map((t) => ({ label: `${taskName(t)}, ${dayLabel(t.day)}`, intent: { ...intent, task: t.id } })),
    };
  }
  const [task] = chosen;
  const stops = intent.pct === 100 && openWait(plan, task.id) ? " También se cerrará su espera." : "";
  return {
    text: `${task.opp}, ${taskName(task)}, del ${dayLabel(task.day)}: pasaría de ${pctOf(plan, task.id)} % a ${intent.pct} %.${stops} ¿Lo guardo?`,
    actions: [{ label: `Guardar ${intent.pct} %`, done: "Avance guardado.", undoable: true, send: { method: "PUT", path: `/blocks/${task.id}/progress`, body: { pct: intent.pct } } }],
  };
}

function space(plan: Plan, area: AreaId | null): Reply {
  const days = DAYS.filter((d) => d.id >= NEXT && d.week === DAYS[NEXT].week);
  const free = (a: AreaId, day: number) => { const l = loadOf(plan, a, day); return Math.max(0, l.capacity - l.load); };
  const when = days.length > 1 ? `del ${dayLabel(days[0].id)} al ${dayLabel(days.at(-1)!.id)}` : `el ${dayLabel(days[0].id)}`;
  if (area) return { text: `Horas de una persona libres en ${areaOf(area).name}, ${when}:`, items: days.map((d) => ({ title: dayLabel(d.id), text: free(area, d.id) ? `${hours(free(area, d.id))} libres` : "Sin espacio" })), links: [{ label: "Ver la asignación de personas", href: "/sistema/personas" }] };
  const items = AREAS.map((a) => ({ a, total: days.reduce((n, d) => n + free(a.id, d.id), 0) })).toSorted((x, y) => y.total - x.total);
  return { text: `Horas de una persona libres ${when}, de más a menos:`, items: items.map(({ a, total }) => ({ title: a.name, text: total ? `${hours(total)} libres` : "Sin espacio" })), links: [{ label: "Ver la asignación de personas", href: "/sistema/personas" }] };
}

export function reply(intent: Intent, plan: Plan): Reply {
  switch (intent.kind) {
    case "atender": {
      const list = plan.opps.map((opp) => ({ opp, status: oppStatus(plan, opp) })).filter(({ status }) => ["bad", "warn", "hold"].includes(status.tone));
      const late = overdue(plan).length;
      if (!list.length) return { text: "Ninguna O.P.P. está en riesgo, atrasada ni en espera." };
      return {
        text: `Hay ${list.length} O.P.P. por atender${late ? ` y ${plural(late, "actividad atrasada", "actividades atrasadas")}` : ""}.`,
        items: list.map(({ opp, status }) => ({ title: opp.id, text: `${status.text}. ${opp.product}.`, opp: opp.id })),
        links: [...(overloads(plan).length ? [{ label: "Reprogramar", href: "/sistema/reprogramar" }] : []), ...(late ? [{ label: "Registrar avance", href: "/sistema/avance#registro" }] : [])],
        next: [{ label: "Preparar el aviso", intent: { kind: "preparar", paper: "riesgos" } }],
      };
    }
    case "orden": {
      const items = plan.opps.filter((o) => intent.opps.includes(o.id)).map((opp) => {
        const end = finishDay(plan.tasks, opp.id);
        const late = overdue(plan).filter(({ task }) => task.opp === opp.id).length;
        return { title: `${opp.id}, ${opp.product}`, opp: opp.id, text: `${oppStatus(plan, opp).text}. ${end === null ? "Sin actividades a la vista" : `Termina el ${dayLabel(end)}`}; su fecha es el ${dateOf(opp.commercial)}.${late ? ` ${plural(late, "actividad atrasada", "actividades atrasadas")}.` : ""}` };
      });
      const stopped = waiting(plan, intent.opps);
      return {
        text: items.length === 1 ? "Así va:" : `Ese pedido tiene ${items.length} O.P.P.:`, items: [...items, ...waitItems(stopped).map((w) => ({ ...w, text: `En espera: ${w.text}` }))],
        links: [{ label: "Reprogramar", href: items.length === 1 ? `/sistema/reprogramar?opp=${encodeURIComponent(intent.opps[0])}` : "/sistema/reprogramar" }],
      };
    }
    case "no-existe": return { text: `No encuentro ${intent.code} en el programa. Revisa el número: puede que no esté registrado o que ya se haya entregado.` };
    case "espacio": return space(plan, intent.area);
    case "esperas": {
      const list = waiting(plan);
      if (!list.length) return { text: "No hay actividades en espera." };
      return { text: `${plural(list.length, "actividad en espera", "actividades en espera")}. Si alguna ya se resolvió, ciérrala aquí.`, items: waitItems(list), actions: list.map(({ wait }) => closing(plan, wait)) };
    }
    case "resolver": {
      const list = waiting(plan, intent.opps);
      if (!list.length) return { text: intent.opps.length ? `${intent.opps.join(", ")} no tiene esperas abiertas.` : "No hay actividades en espera." };
      return { text: list.length === 1 ? "¿Cierro esta espera?" : "¿Cuál cierro?", items: waitItems(list), actions: list.map(({ wait }) => closing(plan, wait)) };
    }
    case "semana": {
      const week = weekScore(plan);
      const late = overdue(plan).length;
      return {
        text: week.spi === null ? "Esta semana todavía no tocaba terminar nada." : `Cumplimiento ${index(week.spi)}, ${spiStatus(week.spi).text.toLowerCase()}. Hecho el ${percent(week.done)}; tocaba el ${percent(week.due)}. ${late ? `Hay ${plural(late, "actividad atrasada", "actividades atrasadas")}.` : "Nada atrasado."}`,
        links: [{ label: "Ver el tablero", href: "/sistema/avance" }], next: [{ label: "Preparar el resumen", intent: { kind: "preparar", paper: "semana" } }],
      };
    }
    case "trabajo": {
      const day = intent.day === "hoy" ? NOW.day : NEXT;
      const name = intent.day === "hoy" ? "Hoy" : nextName();
      if (intent.area) {
        const list = tasksIn(plan.tasks, intent.area, day).toSorted((a, b) => a.slot.start - b.slot.start);
        return { text: list.length ? `${name} en ${areaOf(intent.area).name}: ${plural(list.length, "actividad", "actividades")}.` : `${name} no hay actividades en ${areaOf(intent.area).name}.`, items: list.map((t) => ({ title: `${t.opp}, ${taskName(t)}`, text: `${slotLabel(t.slot, day)}. Avance ${pctOf(plan, t.id)} %.`, opp: t.opp })) };
      }
      const areas = AREAS.map((a) => ({ a, n: tasksIn(plan.tasks, a.id, day).length })).filter(({ n }) => n);
      return {
        text: areas.length ? `${name} (${dayLabel(day)}) hay trabajo en ${plural(areas.length, "área")}.` : `${name} no hay actividades programadas.`,
        next: areas.map(({ a, n }) => ({ label: `${a.name} (${n})`, intent: { kind: "trabajo", day: intent.day, area: a.id } })), links: [{ label: "Ver la hoja del día", href: "/sistema/hoja" }],
      };
    }
    case "preparar":
      return {
        text: `Preparo ${PAPERS[intent.paper]} con el programa actual. Si ya había una versión, se reemplaza. No se envía.`, links: [{ label: "Ver en Correo", href: "/sistema/correo" }],
        actions: [{ label: `Preparar ${PAPERS[intent.paper]}`, done: "Preparado. No se envió.", undoable: false, send: { method: "POST", path: "/mails/prepare", body: { kind: intent.paper } } }],
      };
    case "avance": return progress(plan, intent);
    case "avance-incompleto": return { text: "Para anotar avance dime una O.P.P., la actividad y el porcentaje. Por ejemplo: «anota 80 % en corte de OPP-0205»." };
    case "pedido-nuevo": return { text: "Los pedidos se registran en su pantalla: ahí puedes pegar el desglose desde Excel.", links: [{ label: "Registrar un pedido", href: "/sistema/pedidos" }] };
    case "ayuda": return { text: `Busco en el programa y preparo cambios que tú confirmas. ${EXAMPLES}`, next: STARTERS };
    case "nada": return { text: `No entendí. Reconozco frases sencillas sobre el programa. ${EXAMPLES}`, next: STARTERS };
  }
}
