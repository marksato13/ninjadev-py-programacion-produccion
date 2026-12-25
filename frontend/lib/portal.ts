/** Saludo y cielo del portal según la hora. */
export type Sky = "manana" | "tarde" | "noche";

export const skyAt = (clock: number): Sky => (clock < 5 * 60 || clock >= 18 * 60 + 30 ? "noche" : clock < 12 * 60 ? "manana" : "tarde");
export const GREETING: Record<Sky, string> = { manana: "Buenos días", tarde: "Buenas tardes", noche: "Buenas noches" };

/** Minutos desde medianoche en la planta, esté donde esté el servidor. */
export function plantClock(now = new Date()): number {
  const parts = new Intl.DateTimeFormat("en-GB", { timeZone: "America/Lima", hour: "2-digit", minute: "2-digit", hourCycle: "h23" }).formatToParts(now);
  const read = (type: string) => Number(parts.find((p) => p.type === type)!.value);
  return read("hour") * 60 + read("minute");
}

export const ROUTES = ["/", "/correo", "/pedidos", "/programa", "/reprogramar", "/personas", "/hoja", "/avance", "/ajustes"];

/** Solo se vuelve a una pantalla propia: un enlace preparado por otra persona no puede sacar de la web. */
export function safeReturn(value: unknown): string {
  if (typeof value !== "string" || !value.startsWith("/")) return "/";
  try {
    const url = new URL(value, "http://interno");
    return url.origin === "http://interno" && ROUTES.includes(url.pathname) ? url.pathname + url.search : "/";
  } catch {
    return "/";
  }
}

/** Para buscar sin que importen las tildes ni las mayúsculas. */
export const fold = (text: string) => text.normalize("NFD").replace(/\p{M}/gu, "").toLowerCase();
