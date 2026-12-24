/** Dos semanas de lunes a sábado. Horario provisional de la pregunta 5 (RN-09). */
const FIRST = Date.UTC(2026, 10, 30);
const NAMES = ["Lunes", "Martes", "Miércoles", "Jueves", "Viernes", "Sábado"];
const MONTHS = ["ene", "feb", "mar", "abr", "may", "jun", "jul", "ago", "set", "oct", "nov", "dic"];
const OPEN = 8 * 60;
const LUNCH = 13 * 60;
const LUNCH_MINUTES = 60;

export type Day = { id: number; week: number; iso: string; name: string; short: string; date: string; close: number; minutes: number };

export const DAYS: Day[] = Array.from({ length: 12 }, (_, id) => {
  const weekday = id % 6;
  const week = Math.floor(id / 6);
  const date = new Date(FIRST + (week * 7 + weekday) * 86_400_000);
  const close = (weekday === 5 ? 12 : weekday === 4 ? 17 : 18) * 60;
  return {
    id,
    week,
    iso: date.toISOString().slice(0, 10),
    name: NAMES[weekday],
    short: NAMES[weekday].slice(0, 3),
    date: `${date.getUTCDate()} ${MONTHS[date.getUTCMonth()]}`,
    close,
    minutes: close - OPEN - (close > LUNCH ? LUNCH_MINUTES : 0),
  };
});

export type Moment = { day: number; clock: number };

/** «Ahora» de los datos de ejemplo: martes 1 de diciembre, 15:40. */
export const NOW: Moment = { day: 1, clock: 15 * 60 + 40 };
export const TOMORROW = NOW.day + 1;

/** Minutos de trabajo transcurridos desde la apertura hasta una hora. */
export function workedUntil(day: number, clock: number): number {
  const end = Math.min(Math.max(clock, OPEN), DAYS[day].close);
  const lunch = Math.min(Math.max(end - LUNCH, 0), LUNCH_MINUTES);
  return end - OPEN - lunch;
}

/** Hora del reloj para un minuto de trabajo. Al final de un tramo se queda antes del refrigerio. */
export function clockAt(worked: number, isStart = false): string {
  const morning = LUNCH - OPEN;
  const afterLunch = isStart ? worked >= morning : worked > morning;
  const clock = OPEN + worked + (afterLunch ? LUNCH_MINUTES : 0);
  return hhmm(clock);
}

export function hhmm(clock: number): string {
  return `${String(Math.floor(clock / 60)).padStart(2, "0")}:${String(clock % 60).padStart(2, "0")}`;
}

export function dayLabel(day: number): string {
  return `${DAYS[day].short.toLowerCase()} ${DAYS[day].date}`;
}

export function isoLabel(iso: string): string {
  const date = new Date(`${iso}T00:00:00Z`);
  const weekday = ["dom", "lun", "mar", "mié", "jue", "vie", "sáb"][date.getUTCDay()];
  return `${weekday} ${date.getUTCDate()} ${MONTHS[date.getUTCMonth()]}`;
}
