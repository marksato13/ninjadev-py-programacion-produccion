import type { User } from "./session.ts";

/** RN-11: la prioridad y la plantilla las fija supervisión. Aquí solo se avisa: quien lo impide es el servidor. */
export const isSupervisor = (user: Pick<User, "role">) => user.role === "supervision";
