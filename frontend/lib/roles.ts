import type { User } from "./session.ts";

/** RN-11: la prioridad la fija supervisión. Cuando exista la API, esto se comprueba también allí. */
export const setsPriority = (user: Pick<User, "role">) => user.role === "Supervisión";
