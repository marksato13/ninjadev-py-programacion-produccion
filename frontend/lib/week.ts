export type WeekData = {
  today: string;
  days: { date: string; minutesPerPerson: number }[];
  areas: { name: string; people: number }[];
  orders: { code: string; product: string; quantity: number; due: string; urgent: boolean }[];
  activities: { id: string; order: string; area: string; name: string; people: number }[];
  assignments: { activity: string; date: string; minutes: number }[];
  warnings: { code: string; activity: string | null; minutes: number | null }[];
};

export type Task = {
  id: string;
  order: string;
  name: string;
  people: number;
  minutes: number;
  load: number;
  part: number;
  parts: number;
  urgent: boolean;
  late: boolean;
};

export type Cell = { capacity: number; tasks: Task[] };
export type Day = { date: string; short: string; long: string; isToday: boolean; minutesPerPerson: number };
export type Issue = { order: string; product: string; text: string; dayIndex: number };

export type Week = {
  title: string;
  todayIndex: number;
  days: Day[];
  orders: { code: string; product: string }[];
  rows: { area: string; people: number; cells: Cell[] }[];
  issues: Issue[];
  blocked: boolean;
};

const format = (date: string, options: Intl.DateTimeFormatOptions) =>
  new Intl.DateTimeFormat("es-PE", { ...options, timeZone: "UTC" }).format(new Date(`${date}T00:00:00Z`));

const longDay = (date: string) =>
  `${format(date, { weekday: "long" })} ${format(date, { day: "numeric" })}`;

const fullDay = (date: string) => `${longDay(date)} de ${format(date, { month: "long" }).toLowerCase()}`;

function weekTitle(first: string, last: string): string {
  const start: Intl.DateTimeFormatOptions = { day: "numeric" };
  if (first.slice(0, 7) !== last.slice(0, 7)) start.month = "long";
  if (first.slice(0, 4) !== last.slice(0, 4)) start.year = "numeric";
  return `Semana del ${format(first, start)} al ${format(last, { day: "numeric", month: "long", year: "numeric" })}`;
}

function shortDay(date: string): string {
  const name = format(date, { weekday: "short" }).replace(".", "");
  return `${name[0].toUpperCase()}${name.slice(1)} ${format(date, { day: "numeric" })}`;
}

export function duration(minutes: number): string {
  const hours = Math.floor(minutes / 60);
  const rest = minutes % 60;
  if (!rest) return `${hours} h`;
  return hours ? `${hours} h ${rest} min` : `${rest} min`;
}

/** Une la salida del motor con los pedidos. No decide fechas ni reparte: eso es del motor. */
export function buildWeek(data: WeekData): Week {
  const orders = new Map(data.orders.map((order) => [order.code, order]));
  const activities = new Map(data.activities.map((activity) => [activity.id, activity]));
  const datesByActivity = new Map<string, string[]>();
  for (const { activity, date } of data.assignments) {
    datesByActivity.set(activity, [...(datesByActivity.get(activity) ?? []), date].sort());
  }

  const tasks = new Map<string, Task[]>();
  for (const { activity: id, date, minutes } of data.assignments) {
    const activity = activities.get(id)!;
    const order = orders.get(activity.order)!;
    const dates = datesByActivity.get(id)!;
    const key = `${activity.area}|${date}`;
    const task: Task = {
      id,
      order: order.code,
      name: activity.name,
      people: activity.people,
      minutes,
      load: minutes * activity.people,
      part: dates.indexOf(date) + 1,
      parts: dates.length,
      urgent: order.urgent,
      late: date > order.due,
    };
    tasks.set(key, [...(tasks.get(key) ?? []), task]);
  }
  for (const list of tasks.values()) {
    list.sort((a, b) => Number(b.urgent) - Number(a.urgent) || a.id.localeCompare(b.id));
  }

  const first = data.days[0].date;
  const last = data.days[data.days.length - 1].date;
  return {
    title: weekTitle(first, last),
    todayIndex: Math.max(0, data.days.findIndex((day) => day.date === data.today)),
    days: data.days.map(({ date, minutesPerPerson }) => ({
      date,
      short: shortDay(date),
      long: longDay(date),
      isToday: date === data.today,
      minutesPerPerson,
    })),
    orders: data.orders.map(({ code, product }) => ({ code, product })),
    rows: data.areas.map(({ name, people }) => ({
      area: name,
      people,
      cells: data.days.map(({ date, minutesPerPerson }) => ({
        capacity: people * minutesPerPerson,
        tasks: tasks.get(`${name}|${date}`) ?? [],
      })),
    })),
    issues: data.orders.flatMap((order) => orderIssue(order, data)),
    // Con dependencias en círculo el motor no reparte nada y avisa sin actividad.
    blocked: data.warnings.some((warning) => warning.code === "dependency_cycle"),
  };
}

function orderIssue(order: WeekData["orders"][number], data: WeekData): Issue[] {
  const activities = data.activities.filter((activity) => activity.order === order.code);
  const ids = new Set(activities.map((activity) => activity.id));
  const dates = data.assignments.filter(({ activity }) => ids.has(activity)).map(({ date }) => date).sort();
  const end = dates.at(-1);
  const shown = dates.find((date) => date > order.due) ?? end ?? data.today;
  const dayIndex = Math.max(0, data.days.findIndex(({ date }) => date === shown));
  const due = `Se entrega el ${fullDay(order.due)}`;
  const issue = (text: string) => [{ order: order.code, product: order.product, text, dayIndex }];

  const pending = data.warnings.filter(
    (warning) => warning.activity !== null && ids.has(warning.activity)
      && (warning.code === "insufficient_capacity" || warning.code === "dependency_incomplete"),
  );
  // Si la entrega es posterior a la semana, lo pendiente todavía puede llegar a tiempo.
  if (pending.length && order.due <= data.days[data.days.length - 1].date) {
    const names = pending.map(({ activity, minutes }) => {
      const name = activities.find(({ id }) => id === activity)!.name;
      return minutes ? `${name} (${duration(minutes)})` : name;
    });
    return issue(`${due} y no termina esta semana. Queda sin programar: ${names.join(", ")}.`);
  }

  return end && end > order.due ? issue(`${due} y termina el ${fullDay(end)}.`) : [];
}
