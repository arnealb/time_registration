import { dayOf, timeOf, weekdayOf } from "./time";

export type EventType = "start" | "break_start" | "break_end" | "stop";
export type LogEvent = {
  id: string; employee_id: string; type: EventType; occurred_at: string; recorded_at: string;
  voided: boolean; superseded: boolean; store_id?: string;
};
export type Shift = {
  employeeId: string; storeId: string; startEventId: string; day: string; start: string; end: string | null;
  breaks: { start: string; end: string | null }[];
  /** forgotten: no stop, and too long ago to still be running. */
  status: "working" | "break" | "done" | "forgotten";
  workedMs: number; breakMs: number; issues: string[];
};
export type RosterRow = {
  weekday: number; valid_from: string; planned_start: string | null; planned_end: string | null;
};

/** Keep in step with private.clock_state() in the database. */
export const MAX_SHIFT_MS = 16 * 3_600_000;

/** Derives shifts from the events of one or more employees. */
export function buildShifts(events: LogEvent[], now = Date.now()) {
  const shifts: Shift[] = [];
  const orphans: LogEvent[] = [];
  const byEmployee = Map.groupBy(events.filter((e) => !e.voided && !e.superseded), (e) => e.employee_id);

  for (const list of byEmployee.values()) {
    list.sort((a, b) => Date.parse(a.occurred_at) - Date.parse(b.occurred_at)
      || Date.parse(a.recorded_at) - Date.parse(b.recorded_at));
    let current: Shift | null = null;
    const finish = () => {
      if (current) shifts.push(summarise(current, now));
      current = null;
    };
    for (const event of list) {
      const at = event.occurred_at;
      if (event.type === "start") {
        finish();
        current = {
          employeeId: event.employee_id, storeId: event.store_id ?? "", startEventId: event.id, day: dayOf(at), start: at, end: null,
          breaks: [], status: "forgotten", workedMs: 0, breakMs: 0, issues: [],
        };
        // Only the last shift can still be running.
        if (event === list.findLast((e) => e.type === "start") && now - Date.parse(at) < MAX_SHIFT_MS) {
          current.status = "working";
        }
        continue;
      }
      if (!current) { orphans.push(event); continue; }
      const shift: Shift = current;
      const openBreak = shift.breaks.find((b) => !b.end);
      if (event.type === "break_start") {
        if (openBreak) shift.issues.push(`Dubbele start van pauze om ${timeOf(at)}`);
        else shift.breaks.push({ start: at, end: null });
      } else if (event.type === "break_end") {
        if (openBreak) openBreak.end = at;
        else shift.issues.push(`Einde pauze zonder begin om ${timeOf(at)}`);
      } else {
        if (openBreak) {
          openBreak.end = at;
          shift.issues.push("Gestopt tijdens een pauze");
        }
        shift.end = at;
        finish();
      }
    }
    finish();
  }
  shifts.sort((a, b) => Date.parse(a.start) - Date.parse(b.start));
  return { shifts, orphans };
}

function summarise(shift: Shift, now: number): Shift {
  const running = shift.status === "working" && !shift.end;
  if (shift.end) shift.status = "done";
  else if (running && shift.breaks.some((b) => !b.end)) shift.status = "break";
  if (shift.status === "forgotten") shift.issues.push("Uitklokken vergeten");

  const until = shift.end ? Date.parse(shift.end) : now;
  shift.breakMs = shift.breaks.reduce(
    (sum, b) => sum + (b.end || running ? (b.end ? Date.parse(b.end) : now) - Date.parse(b.start) : 0), 0);
  // Without an end there is nothing honest to count, so it stays 0 until corrected.
  shift.workedMs = shift.status === "forgotten" ? 0 : until - Date.parse(shift.start) - shift.breakMs;
  if (shift.end && until - Date.parse(shift.start) > MAX_SHIFT_MS) shift.issues.push("Langer dan 16 uur");
  return shift;
}

export const sum = (shifts: Shift[], key: "workedMs" | "breakMs") => shifts.reduce((n, s) => n + s[key], 0);

export type Totals = { workedMs: number; breakMs: number; days: number; toCheck: number; perStore: Map<string, number> };

/** Forgotten shifts add no hours and no day, but do count as something to check. */
export function totalsOf(shifts: Shift[]): Totals {
  const counted = shifts.filter((s) => s.status !== "forgotten");
  const perStore = new Map<string, number>();
  for (const s of counted) perStore.set(s.storeId, (perStore.get(s.storeId) ?? 0) + s.workedMs);
  return {
    workedMs: sum(counted, "workedMs"), breakMs: sum(counted, "breakMs"), perStore,
    days: new Set(counted.map((s) => s.day)).size, toCheck: shifts.filter((s) => s.issues.length).length,
  };
}

/** The roster that applied on a date, or null when none was set yet. */
export function plannedFor(roster: RosterRow[], date: string) {
  return roster
    .filter((r) => r.weekday === weekdayOf(date) && r.valid_from <= date)
    .sort((a, b) => b.valid_from.localeCompare(a.valid_from))[0] ?? null;
}

const TOLERANCE_MINUTES = 5;
const minutes = (time: string) => Number(time.slice(0, 2)) * 60 + Number(time.slice(3, 5));

/** Differences between one day's shifts and the roster, in words. */
export function deviations(roster: RosterRow[], date: string, shifts: Shift[], now = Date.now()): string[] {
  const plan = plannedFor(roster, date);
  if (!plan) return [];
  const first = shifts[0];
  const last = shifts.at(-1);
  if (!plan.planned_start || !plan.planned_end) return first ? ["Gewerkt op een vrije dag"] : [];
  if (!first || !last) return date < dayOf(now) ? ["Gepland, niet geregistreerd"] : [];

  const out: string[] = [];
  const startDiff = minutes(timeOf(first.start)) - minutes(plan.planned_start);
  if (Math.abs(startDiff) > TOLERANCE_MINUTES) out.push(`${Math.abs(startDiff)} min ${startDiff > 0 ? "later" : "vroeger"} begonnen`);
  if (last.end) {
    const planned = minutes(plan.planned_end);
    const endDiff = minutes(timeOf(last.end)) + (dayOf(last.end) > date ? 1440 : 0) - planned;
    if (Math.abs(endDiff) > TOLERANCE_MINUTES) out.push(`${Math.abs(endDiff)} min ${endDiff > 0 ? "later" : "vroeger"} gestopt`);
  }
  return out;
}
