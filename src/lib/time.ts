// Times are stored in UTC and shown in Belgian time. Dates are "YYYY-MM-DD" strings.
export const TZ = "Europe/Brussels";

const parts = new Intl.DateTimeFormat("sv-SE", {
  timeZone: TZ, year: "numeric", month: "2-digit", day: "2-digit",
  hour: "2-digit", minute: "2-digit", second: "2-digit",
});

/** "YYYY-MM-DD HH:mm:ss" on the wall clock in Brussels. */
export const wallClock = (t: string | number | Date) => parts.format(new Date(t));
export const dayOf = (t: string | number | Date) => wallClock(t).slice(0, 10);
export const timeOf = (t: string | number | Date) => wallClock(t).slice(11, 16);
export const today = () => dayOf(Date.now());

/** Reads a Brussels wall-clock time. In the repeated autumn hour it picks the first one. */
export function brusselsToUtc(date: string, time: string): Date {
  const target = Date.parse(`${date}T${time.slice(0, 5)}:00Z`);
  if (Number.isNaN(target)) throw new Error("invalid_time");
  for (const offset of [2, 1]) {
    const candidate = target - offset * 3_600_000;
    if (Date.parse(wallClock(candidate).replace(" ", "T") + "Z") === target) return new Date(candidate);
  }
  throw new Error("invalid_time"); // skipped by the spring clock change
}

export const isDate = (s: unknown): s is string =>
  typeof s === "string" && /^\d{4}-\d{2}-\d{2}$/.test(s) && !Number.isNaN(Date.parse(s))
  && new Date(s).toISOString().startsWith(s);

export const addDays = (date: string, n: number) =>
  new Date(Date.parse(date) + n * 86_400_000).toISOString().slice(0, 10);

/** ISO weekday, Monday = 1. */
export const weekdayOf = (date: string) => new Date(date).getUTCDay() || 7;
export const mondayOf = (date: string) => addDays(date, 1 - weekdayOf(date));

export const WEEKDAYS = ["maandag", "dinsdag", "woensdag", "donderdag", "vrijdag", "zaterdag", "zondag"];

export const formatDate = (date: string, options: Intl.DateTimeFormatOptions = { weekday: "long", day: "numeric", month: "long" }) =>
  new Intl.DateTimeFormat("nl-BE", { timeZone: "UTC", ...options }).format(new Date(date));

export function formatDuration(ms: number) {
  const minutes = Math.round(ms / 60_000);
  return `${Math.floor(minutes / 60)}u${String(minutes % 60).padStart(2, "0")}`;
}
