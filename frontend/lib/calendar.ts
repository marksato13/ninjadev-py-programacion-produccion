/**
 * El calendario llega del servidor con cada plan (RN-09, pregunta 5): aquí solo se lee.
 * `DAYS`, `NOW` y `NEXT` cambian con `setCalendar`; quien los importa ve siempre el último valor.
 */
const NAMES = ["Domingo", "Lunes", "Martes", "Miércoles", "Jueves", "Viernes", "Sábado"];
const MONTHS = ["ene", "feb", "mar", "abr", "may", "jun", "jul", "ago", "set", "oct", "nov", "dic"];

/** Tramo de trabajo, en minutos desde la medianoche. */
export type Period = [start: number, end: number];
export type Day = {
  id: number;
  /** 0 es la semana actual; las anteriores son negativas. */
  week: number;
  iso: string; name: string; short: string; date: string;
  periods: Period[];
  /** Minutos de turno. */
  minutes: number;
};
export type Moment = { day: number; clock: number };
export type Calendar = { days: Day[]; now: Moment };

/** Días laborables que se pueden ver, más hoy aunque no se trabaje. */
export let DAYS: Day[] = [];
export let NOW: Moment = { day: 0, clock: 0 };
/** El siguiente día de trabajo. */
export let NEXT = 0;

export function makeDay(id: number, week: number, iso: string, periods: Period[]): Day {
  const date = new Date(`${iso}T00:00:00Z`);
  const name = NAMES[date.getUTCDay()];
  return {
    id, week, iso, name, short: name.slice(0, 3), date: `${date.getUTCDate()} ${MONTHS[date.getUTCMonth()]}`,
    periods, minutes: periods.reduce((n, [start, end]) => n + end - start, 0),
  };
}

export function setCalendar({ days, now }: Calendar) {
  DAYS = days;
  NOW = now;
  NEXT = days.find((d) => d.id > now.day && d.minutes > 0)?.id ?? days.length - 1;
}

export const weekDays = (week: number) => DAYS.filter((d) => d.week === week);
export const inThisWeek = (item: { day: number }) => DAYS[item.day].week === 0;

/** «Mañana» solo si de verdad es mañana: después del sábado viene el lunes. */
export const nextName = () => (Date.parse(DAYS[NEXT].iso) - Date.parse(DAYS[NOW.day].iso) === 86_400_000 ? "Mañana" : "Próximo día");

/** Minutos de trabajo transcurridos desde la apertura hasta una hora. */
export const workedUntil = (day: number, clock: number) =>
  DAYS[day].periods.reduce((n, [start, end]) => n + Math.max(0, Math.min(clock, end) - start), 0);

/** Hora del reloj para un minuto de trabajo. Al final de un tramo se queda antes del refrigerio, salvo que algo empiece ahí. */
export function clockAt(worked: number, day: number, isStart = false): string {
  const { periods } = DAYS[day];
  let left = worked;
  for (const [i, [start, end]] of periods.entries()) {
    const length = end - start;
    if (left < length || (left === length && !isStart) || i === periods.length - 1) return hhmm(start + left);
    left -= length;
  }
  return hhmm(0);
}

export function hhmm(clock: number): string {
  return `${String(Math.floor(clock / 60)).padStart(2, "0")}:${String(clock % 60).padStart(2, "0")}`;
}

/** Horario del día para la hoja impresa. */
export function shiftText(day: number): string {
  const { periods } = DAYS[day];
  if (!periods.length) return "sin turno";
  const breaks = periods.slice(1).map(([start], i) => `de ${hhmm(periods[i][1])} a ${hhmm(start)}`);
  return `de ${hhmm(periods[0][0])} a ${hhmm(periods.at(-1)![1])}${breaks.length ? `, refrigerio ${breaks.join(" y ")}` : ""}`;
}

/** Horas en punto en las que hay turno. */
export const shiftHours = (day: number) =>
  Array.from({ length: 24 }, (_, h) => h * 60).filter((clock) => DAYS[day].periods.some(([start, end]) => clock >= start && clock < end));

export const dayLabel = (day: number) => isoLabel(DAYS[day].iso);

export function isoLabel(iso: string): string {
  const { short, date } = makeDay(0, 0, iso, []);
  return `${short.toLowerCase()} ${date}`;
}
