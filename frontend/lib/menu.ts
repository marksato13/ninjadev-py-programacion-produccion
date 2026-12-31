import type { IconName } from "../components/icon.tsx";
import { can, type Permission } from "./roles.ts";
import type { User } from "./session.ts";

/** `needs`: basta uno de esos permisos. Vacío es para cualquiera con sesión. */
export type Entry = { href: string; label: string; short: string; icon: IconName; needs: Permission[] };

export const HOME: Entry = { href: "/sistema", label: "Inicio", short: "Inicio", icon: "home", needs: [] };

export const MENU: { title: string; links: Entry[] }[] = [
  { title: "Vender", links: [
    { href: "/sistema/solicitudes", label: "Solicitudes de la web", short: "Solicitudes", icon: "request", needs: ["ventas.ver"] },
    { href: "/sistema/cotizaciones", label: "Cotizaciones", short: "Cotizar", icon: "quote", needs: ["ventas.ver"] },
    { href: "/sistema/clientes", label: "Clientes", short: "Clientes", icon: "client", needs: ["ventas.ver"] },
  ] },
  { title: "Planificar", links: [
    { href: "/sistema/correo", label: "Correo", short: "Correo", icon: "mail", needs: ["produccion.editar"] },
    { href: "/sistema/pedidos", label: "Registro de pedido", short: "Pedidos", icon: "order", needs: ["produccion.editar"] },
    { href: "/sistema/programa", label: "Programa de la semana", short: "Programa", icon: "week", needs: ["produccion.ver"] },
    { href: "/sistema/reprogramar", label: "Reprogramar", short: "Reprogramar", icon: "shift", needs: ["produccion.editar"] },
  ] },
  { title: "Abastecer", links: [
    { href: "/sistema/almacen", label: "Almacén", short: "Almacén", icon: "box", needs: ["almacen.ver"] },
    { href: "/sistema/compras", label: "Compras", short: "Compras", icon: "cart", needs: ["compras.ver"] },
    { href: "/sistema/proveedores", label: "Proveedores", short: "Proveedores", icon: "truck", needs: ["compras.ver"] },
  ] },
  { title: "Preparar el día", links: [
    { href: "/sistema/personas", label: "Asignación de personas", short: "Personas", icon: "people", needs: ["produccion.editar"] },
    { href: "/sistema/hoja", label: "Hoja del día", short: "Hoja", icon: "sheet", needs: ["produccion.ver"] },
  ] },
  { title: "Revisar y entregar", links: [
    { href: "/sistema/calidad", label: "Calidad", short: "Calidad", icon: "quality", needs: ["calidad.ver"] },
    { href: "/sistema/despachos", label: "Despachos", short: "Despachos", icon: "send", needs: ["instalaciones.ver"] },
    { href: "/sistema/instalaciones", label: "Instalaciones", short: "Instalar", icon: "install", needs: ["instalaciones.ver"] },
  ] },
  { title: "Seguir", links: [
    { href: "/sistema/avance", label: "Tablero de avance", short: "Avance", icon: "progress", needs: ["produccion.ver"] },
    { href: "/sistema/mantenimiento", label: "Mantenimiento", short: "Máquinas", icon: "wrench", needs: ["mantenimiento.ver"] },
    { href: "/sistema/gerencia", label: "Indicadores", short: "Indicadores", icon: "gauge", needs: ["gerencia.ver"] },
  ] },
  { title: "Administrar", links: [
    { href: "/sistema/web", label: "Web pública", short: "Web", icon: "globe", needs: ["web.editar"] },
    { href: "/sistema/ajustes", label: "Ajustes y registro", short: "Ajustes", icon: "settings", needs: [] },
  ] },
];

const ENTRIES = [HOME, ...MENU.flatMap((group) => group.links)];
const open = (user: Pick<User, "permissions">, entry: Entry) => !entry.needs.length || can(user, ...entry.needs);

/** El menú de una persona, sin los grupos que se le quedan vacíos. */
export const menuFor = (user: Pick<User, "permissions">) =>
  MENU.map((group) => ({ ...group, links: group.links.filter((link) => open(user, link)) })).filter((group) => group.links.length);

/** Las pantallas del trabajo propio: donde la persona edita, y no solo mira. */
const isOwn = (user: Pick<User, "permissions">, entry: Entry) =>
  entry.needs.some((need) => need === "gerencia.ver" || can(user, need.replace(/\.ver$/, ".editar") as Permission)) && open(user, entry);

/** Todas las pantallas de una persona, primero las de su trabajo. */
export const ownFirst = (user: Pick<User, "permissions">) =>
  menuFor(user).flatMap((group) => group.links).toSorted((a, b) => Number(isOwn(user, b)) - Number(isOwn(user, a)));

/** Lo que se consulta de pie con el teléfono en la mano; el resto queda en el menú. */
const DAILY = ["/sistema/programa", "/sistema/personas", "/sistema/hoja", "/sistema/avance", "/sistema/ajustes"];
export function thumbFor(user: Pick<User, "permissions">): Entry[] {
  const links = ownFirst(user);
  /* Quien lleva la producción tiene más de cuatro propias: valen las de uso diario. */
  const planner = can(user, "produccion.editar");
  const order = (entry: Entry) => (!planner && isOwn(user, entry) ? -1 : rank(entry));
  return [HOME, ...links.toSorted((a, b) => order(a) - order(b)).slice(0, 4).toSorted((a, b) => links.indexOf(a) - links.indexOf(b))];
}
const rank = (entry: Entry) => { const at = DAILY.indexOf(entry.href); return at < 0 ? DAILY.length : at; };

/** La entrada del menú a la que pertenece una dirección, también si es una ficha dentro de ella. */
export const entryOf = (path: string) => ENTRIES.filter((e) => path === e.href || (e !== HOME && path.startsWith(`${e.href}/`))).at(-1);
export function allowed(user: Pick<User, "permissions">, path: string) {
  const entry = entryOf(path);
  return !entry || open(user, entry);
}
