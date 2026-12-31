const number = (digits: number) =>
  new Intl.NumberFormat("es-ES", { minimumFractionDigits: 0, maximumFractionDigits: digits, useGrouping: "always" });
const one = number(1);
const ratio = new Intl.NumberFormat("es-ES", { minimumFractionDigits: 2, maximumFractionDigits: 2, useGrouping: "always" });

export const hours = (minutes: number) => `${one.format(minutes / 60)}\u00a0h`;
export const percent = (value: number) => `${Math.round(value * 100)}\u00a0%`;
export const index = (value: number) => ratio.format(value);
export const plural = (n: number, singular: string, many = `${singular}s`) => `${n} ${n === 1 ? singular : many}`;

/** Para seguir una frase: baja solo la primera letra y respeta siglas como «O.P.». */
export const lowerFirst = (text: string) => text.charAt(0).toLowerCase() + text.slice(1);

/**
 * Minutos reales como los escribe la planta: 45, 12,5, 12.5 o 1:30 (RF-19).
 * Devuelve null si no se entiende; quien llama conserva el valor anterior.
 */
export function parseMinutes(text: string): number | null {
  const value = text.trim();
  const clock = /^(\d{1,3}):([0-5]\d)$/.exec(value);
  if (clock) return Number(clock[1]) * 60 + Number(clock[2]);
  if (!/^\d{1,5}([.,]\d{1,2})?$/.test(value)) return null;
  return Number(value.replace(",", "."));
}

const clock = new Intl.DateTimeFormat("es-PE", { timeZone: "America/Lima", day: "numeric", month: "long", hour: "2-digit", minute: "2-digit", hourCycle: "h23" });
/** Día y hora de la planta: «1 de diciembre, 15:40». */
export const moment = (iso: string) => clock.format(new Date(iso));

/** Importe en soles, con la misma coma decimal que el resto del sistema. */
export const money = (value: number) => `S/\u00a0${ratio.format(value)}`;
/** Fecha corta de un día suelto: «05/12/2026». */
export const shortDate = (iso: string) => iso.split("-").reverse().join("/");
/** Un día, tantos días después. */
export const plusDays = (iso: string, days: number) => new Date(Date.parse(iso) + days * 86_400_000).toISOString().slice(0, 10);
const loose = new Intl.NumberFormat("es-ES", { maximumFractionDigits: 2, useGrouping: "always" });
const units = (unit: string) => (unit.length < 3 || !/^\p{L}+$/u.test(unit) || unit.endsWith("s") ? unit : /[aeiou]$/.test(unit) ? `${unit}s` : unit.endsWith("ón") ? `${unit.slice(0, -2)}ones` : `${unit}es`);
/** Una cantidad de material con su unidad: «12,5 kg», «1 bolsa», «3 galones». */
export const amount = (value: number, unit = "") => `${loose.format(value)}${unit ? `\u00a0${value === 1 ? unit : units(unit)}` : ""}`;
