import { addDays, formatDate, isDate, mondayOf, today } from "./time";

export type Period = {
  kind: "week" | "maand"; from: string; to: string; label: string;
  /** Query strings for the same page. */
  query: string; previous: string; next: string; asWeek: string; asMonth: string;
};
type Param = string | string[] | undefined;

const monthOf = (date: string) => date.slice(0, 7);

/** Reads ?week=2026-12-21 or ?maand=2026-12. Without either it is the current week. */
export function readPeriod(params: { week?: Param; maand?: Param }, now = today()): Period {
  const first = `${params.maand}-01`;
  if (typeof params.maand === "string" && isDate(first)) {
    const nextMonth = `${monthOf(addDays(first, 31))}-01`;
    const to = addDays(nextMonth, -1);
    return {
      kind: "maand", from: first, to, label: formatDate(first, { month: "long", year: "numeric" }),
      query: `maand=${monthOf(first)}`, previous: `maand=${monthOf(addDays(first, -1))}`, next: `maand=${monthOf(nextMonth)}`,
      asWeek: `week=${mondayOf(now >= first && now <= to ? now : first)}`, asMonth: `maand=${monthOf(first)}`,
    };
  }
  const from = mondayOf(isDate(params.week) ? params.week : now);
  const to = addDays(from, 6);
  const short = { day: "numeric", month: "short" } as const;
  return {
    kind: "week", from, to, label: `${formatDate(from, short)} – ${formatDate(to, { ...short, year: "numeric" })}`,
    query: `week=${from}`, previous: `week=${addDays(from, -7)}`, next: `week=${addDays(from, 7)}`,
    asWeek: `week=${from}`, asMonth: `maand=${monthOf(now >= from && now <= to ? now : from)}`,
  };
}

/** The weeks that touch a month, cut off at its first and last day. */
export function weeksIn(period: Period) {
  const weeks = [];
  for (let monday = mondayOf(period.from); monday <= period.to; monday = addDays(monday, 7)) {
    const sunday = addDays(monday, 6);
    weeks.push({ monday, from: monday < period.from ? period.from : monday, to: sunday > period.to ? period.to : sunday });
  }
  return weeks;
}
