import { createBackup } from "./backup";
import { uploadBackup } from "./google";
import { appUrl } from "./invites";
import { syncSheet } from "./sheet-sync";
import { buildShifts } from "./shifts";
import { fetchAll, type Db } from "./supabase/service";
import { timeOf, today } from "./time";

export type SendMail = (to: string, subject: string, text: string, idempotencyKey: string) => Promise<void>;

const sendMail: SendMail = async (to, subject, text, idempotencyKey) => {
  const response = await fetch("https://api.resend.com/emails", {
    method: "POST",
    headers: {
      authorization: `Bearer ${process.env.RESEND_API_KEY}`,
      "content-type": "application/json",
      "idempotency-key": idempotencyKey,
    },
    body: JSON.stringify({ from: process.env.MAIL_FROM, to, subject, text }),
    signal: AbortSignal.timeout(10_000),
  });
  if (!response.ok) throw new Error(`Resend ${response.status}`);
};

/** One mail per shift that is still open tonight, for employees with an e-mail address. */
export async function sendReminders(db: Db, send: SendMail = sendMail) {
  const since = new Date(Date.now() - 2 * 86_400_000).toISOString();
  const events = await fetchAll((from, to) => db.from("event_log").select("*")
    .gte("occurred_at", since).order("occurred_at").order("id").range(from, to));
  const open = buildShifts(events as never).shifts.filter((s) => s.status !== "done");
  let sent = 0;
  const failures: string[] = [];
  for (const shift of open) {
    const { data: employee } = await db.from("employees").select("name, email, active, companies(active)").eq("id", shift.employeeId).single();
    const { data: earlier } = await db.from("reminders").select("start_event_id").eq("start_event_id", shift.startEventId).maybeSingle();
    if (!employee?.email || !employee.active || !employee.companies?.active || earlier) continue;
    try {
      await send(employee.email, "Ben je vergeten uit te klokken?",
        `Dag ${employee.name}\n\nJe bent om ${timeOf(shift.start)} gestart en nog niet uitgeklokt. Ben je al klaar met werken? Laat dan aan je beheerder weten hoe laat je gestopt bent.\n\nJe uren: ${appUrl()}/uren`,
        `reminder-${shift.startEventId}`);
      await db.from("reminders").insert({ start_event_id: shift.startEventId });
      sent++;
    } catch (cause) {
      failures.push(String(cause));
    }
  }
  if (failures.length) throw new Error(failures.join("; "));
  return sent;
}

/** Runs every job even when an earlier one fails, then reports the failures together. */
export async function runNightly(db: Db) {
  const { data: connected, error } = await db.from("google_connections").select("*");
  if (error) throw new Error(error.message);
  const jobs: Record<string, () => Promise<unknown>> = {
    async reminders() {
      if (!process.env.RESEND_API_KEY || !process.env.MAIL_FROM) return "not configured";
      return sendReminders(db);
    },
  };
  for (const connection of connected) {
    const id = connection.company_id;
    jobs[`backup ${id}`] = async () => {
      const result = await uploadBackup(connection, `backup ${today()}.json`, JSON.stringify(await createBackup(db, id)))
        .then(() => ({ last_backup_at: new Date().toISOString(), last_error: null }), (cause) => ({ last_error: String(cause).slice(0, 500) }));
      await db.from("google_connections").update(result).eq("company_id", id);
      if (result.last_error) throw new Error(result.last_error);
    };
    // After the backup, which clears the last error when it succeeds.
    jobs[`sheet ${id}`] = () => syncSheet(db, id);
  }
  const failed: string[] = [];
  for (const [name, job] of Object.entries(jobs)) {
    try {
      console.log(`nightly ${name}:`, (await job()) ?? "ok");
    } catch (cause) {
      console.error(`nightly ${name} failed:`, cause);
      failed.push(name);
    }
  }
  if (failed.length) throw new Error(`nightly failed: ${failed.join(", ")}`);
}
