import "server-only";
import { buildShifts, type LogEvent } from "./shifts";
import { fetchAll, type Db } from "./supabase/service";
import { addDays, brusselsToUtc } from "./time";

export type EventRow = LogEvent & {
  company_id: string; store_id: string; source: "tag" | "app" | "admin"; created_by: string; replaces_id: string | null; reason: string | null;
};

/** Events and shifts for shifts that start between two dates, both included. */
export async function loadPeriod(db: Db, from: string, to: string, employeeId?: string) {
  // One extra day on both sides, so shifts across midnight are complete.
  const rows = await fetchAll((first, last) => {
    let query = db.from("event_log").select("*")
      .gte("occurred_at", brusselsToUtc(addDays(from, -1), "00:00").toISOString())
      .lt("occurred_at", brusselsToUtc(addDays(to, 2), "00:00").toISOString());
    if (employeeId) query = query.eq("employee_id", employeeId);
    return query.order("occurred_at").order("recorded_at").order("id").range(first, last);
  }) as unknown as EventRow[];
  const { shifts, orphans } = buildShifts(rows);
  const start = brusselsToUtc(from, "00:00").getTime();
  const end = brusselsToUtc(addDays(to, 1), "00:00").getTime();
  const inside = (e: LogEvent) => Date.parse(e.occurred_at) >= start && Date.parse(e.occurred_at) < end;
  return {
    events: rows.filter(inside),
    orphans: orphans.filter(inside),
    shifts: shifts.filter((s) => s.day >= from && s.day <= to),
  };
}
