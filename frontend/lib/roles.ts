import type { User } from "./session.ts";

/** Los mismos nombres que `backend/app/modules/cuentas/permisos.py`. */
export type Permission =
  | "produccion.ver" | "produccion.editar" | "produccion.aprobar" | "ventas.ver" | "ventas.editar" | "almacen.ver" | "almacen.editar"
  | "compras.ver" | "compras.pedir" | "compras.editar" | "calidad.ver" | "calidad.editar" | "instalaciones.ver" | "instalaciones.editar"
  | "mantenimiento.ver" | "mantenimiento.editar" | "gerencia.ver" | "web.editar" | "cuentas.editar";

/** Si tiene alguno de esos permisos. Aquí solo decide qué se enseña: quien lo impide es el servidor. */
export const can = (user: Pick<User, "permissions">, ...permissions: Permission[]) => permissions.some((p) => user.permissions.includes(p));

/** RN-11: la prioridad y la plantilla las fija supervisión. */
export const isSupervisor = (user: Pick<User, "permissions">) => can(user, "produccion.aprobar");
