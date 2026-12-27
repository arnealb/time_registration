import { appendRows, googleConfigured } from "./google";
import { TYPE_LABEL } from "./labels";
import type { Db } from "./supabase/service";
import { wallClock } from "./time";

/**
 * Sends waiting events to the company's Google Sheet. A failed write stays in
 * the outbox and goes along with the next clock-in or the nightly job. If Google
 * accepted the rows but our confirmation got lost they are sent twice, which is
 * why the first column is the event id.
 */
export async function syncSheet(db: Db, companyId: string, append = appendRows, configured = googleConfigured()) {
  if (!configured) return 0;
  const { data: company } = await db.from("companies").select("sheet_id").eq("id", companyId).single();
  if (!company?.sheet_id) return 0;

  let total = 0;
  for (;;) {
    const { data: ids, error } = await db.rpc("claim_sheet_rows", { p_company: companyId });
    if (error) throw new Error(error.message);
    if (!ids?.length) return total;
    try {
      const { data: events, error: readError } = await db.from("events")
        .select("*, employee:employees!events_employee_id_company_id_fkey(name), store:stores(name), author:employees!events_created_by_fkey(name)")
        .in("id", ids).order("recorded_at").order("id");
      if (readError) throw new Error(readError.message);
      await append(company.sheet_id, events.map((e) => [
        e.id, e.employee?.name ?? "", e.store?.name ?? "", TYPE_LABEL[e.type], wallClock(e.occurred_at),
        wallClock(e.recorded_at), e.source === "tag" ? "tag" : "beheer", e.author?.name ?? "",
        e.replaces_id ?? "", e.voided ? "geannuleerd" : "", e.reason ?? "",
      ]));
    } catch (cause) {
      const message = cause instanceof Error ? cause.message : String(cause);
      await db.from("sheet_outbox").update({ claimed_at: null, last_error: message.slice(0, 500) }).in("event_id", ids);
      throw cause;
    }
    const { error: doneError } = await db.from("sheet_outbox")
      .update({ synced_at: new Date().toISOString(), last_error: null }).in("event_id", ids);
    if (doneError) throw new Error(doneError.message);
    total += ids.length;
  }
}
