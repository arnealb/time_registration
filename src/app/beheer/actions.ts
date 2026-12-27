"use server";
import { randomBytes } from "node:crypto";
import { revalidatePath } from "next/cache";
import { cookies } from "next/headers";
import { redirect } from "next/navigation";
import { after } from "next/server";
import { requireAdmin } from "@/lib/auth";
import { consentUrl, googleConfigured, revoke } from "@/lib/google";
import { appUrl, createInvite } from "@/lib/invites";
import { errorCode, EVENT_TYPES } from "@/lib/labels";
import { syncSheet } from "@/lib/sheet-sync";
import type { EventType } from "@/lib/shifts";
import { serviceClient } from "@/lib/supabase/service";
import { brusselsToUtc, isDate } from "@/lib/time";

const text = (form: FormData, key: string) => String(form.get(key) ?? "").trim();
const back = (path: string, params: Record<string, string>): never => {
  revalidatePath("/", "layout");
  redirect(`${path}?${new URLSearchParams(params)}`);
};
const dbCode = (error: { code?: string; message: string }) => (error.code === "23505" ? "duplicate" : errorCode(error.message));
const EMAIL = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;

function syncLater(companyId: string) {
  after(() => syncSheet(serviceClient(), companyId).catch((cause) => console.error("sheet sync failed:", cause)));
}

export async function addEmployee(form: FormData) {
  const { db, me } = await requireAdmin();
  const name = text(form, "name");
  if (!name) back("/beheer/medewerkers", { fout: "invalid_input" });
  const { data, error } = await db.from("employees")
    .insert({ company_id: me.company_id, name })
    .select("id").single();
  if (error) return back("/beheer/medewerkers", { fout: dbCode(error) });
  back(`/beheer/medewerkers/${data.id}`, { ok: `${name} is toegevoegd. Stuur nu een uitnodiging.` });
}

export async function updateEmployee(id: string, form: FormData) {
  const { db, me } = await requireAdmin();
  const path = `/beheer/medewerkers/${id}`;
  const name = text(form, "name");
  const email = text(form, "email");
  const role = form.get("admin") ? "admin" as const : "employee" as const;
  const active = Boolean(form.get("active"));
  if (!name || (email && !EMAIL.test(email))) back(path, { fout: "invalid_input" });
  if (id === me.id && (!active || role !== "admin")) back(path, { fout: "own_account" });
  const { error } = await db.from("employees").update({ name, email: email || null, role, active }).eq("id", id);
  back(path, error ? { fout: dbCode(error) } : { ok: "Gegevens bewaard." });
}

/** Returns the link once; it cannot be looked up again later. */
export async function inviteLink(id: string): Promise<string | null> {
  const { db } = await requireAdmin();
  const { data } = await db.from("employees").select("id").eq("id", id).eq("active", true).maybeSingle();
  return data ? createInvite(serviceClient(), data.id) : null;
}

/** For a lost phone: removes the login, which ends every session, and open invites. */
export async function signOutDevices(id: string) {
  const { db } = await requireAdmin();
  const path = `/beheer/medewerkers/${id}`;
  const { data } = await db.from("employees").select("id, user_id").eq("id", id).maybeSingle();
  if (!data) return back("/beheer/medewerkers", { fout: "unknown" });
  const service = serviceClient();
  const { error } = await service.from("invites").update({ used_at: new Date().toISOString() }).eq("employee_id", data.id).is("used_at", null);
  if (error) back(path, { fout: "unknown" });
  if (data.user_id) {
    const { error: deleteError } = await service.auth.admin.deleteUser(data.user_id);
    if (deleteError) back(path, { fout: "unknown" });
  }
  back(path, { ok: "Alle toestellen zijn afgemeld. Stuur een nieuwe uitnodiging." });
}

export async function saveRoster(id: string, form: FormData) {
  const { db } = await requireAdmin();
  const path = `/beheer/medewerkers/${id}`;
  const validFrom = text(form, "valid_from");
  if (!isDate(validFrom)) back(path, { fout: "invalid_input" });
  const rows = [1, 2, 3, 4, 5, 6, 7].map((weekday) => ({
    employee_id: id, weekday, valid_from: validFrom,
    planned_start: text(form, `start_${weekday}`) || null, planned_end: text(form, `end_${weekday}`) || null,
  }));
  if (rows.some((r) => !r.planned_start !== !r.planned_end || (r.planned_start && r.planned_end! <= r.planned_start))) {
    back(path, { fout: "invalid_input" });
  }
  const { error } = await db.from("rosters").upsert(rows, { onConflict: "employee_id,weekday,valid_from" });
  back(path, error ? { fout: dbCode(error) } : { ok: "Uurrooster bewaard." });
}

/** Adds an entry, or corrects or cancels an existing one. The old entry always stays. */
export async function recordEvent(employeeId: string, week: string, replaces: string | null, form: FormData) {
  const { db, me } = await requireAdmin();
  const path = `/beheer/medewerkers/${employeeId}`;
  const type = text(form, "type") as EventType;
  const date = text(form, "date");
  let occurredAt: Date | undefined;
  try {
    if (isDate(date)) occurredAt = brusselsToUtc(date, text(form, "time"));
  } catch { /* reported below */ }
  if (!occurredAt || !EVENT_TYPES.includes(type)) return back(path, { week, fout: "invalid_time" });
  const { error } = await db.rpc("admin_record_event", {
    p_employee: employeeId, p_store: text(form, "store"), p_type: type, p_occurred_at: occurredAt.toISOString(),
    p_reason: text(form, "reason"), ...(replaces ? { p_replaces: replaces, p_voided: form.get("intent") === "void" } : {}),
  });
  if (!error) syncLater(me.company_id);
  back(path, error ? { week, fout: dbCode(error) } : { week, ok: "Bewaard. De oude registratie blijft zichtbaar in de geschiedenis." });
}

export async function addStore(form: FormData) {
  const { db, me } = await requireAdmin();
  const name = text(form, "name");
  if (!name) back("/beheer/winkels", { fout: "invalid_input" });
  const { error } = await db.from("stores").insert({ company_id: me.company_id, name });
  back("/beheer/winkels", error ? { fout: dbCode(error) } : { ok: "Winkel toegevoegd." });
}

export async function renameStore(id: string, form: FormData) {
  const { db } = await requireAdmin();
  const name = text(form, "name");
  if (!name) back("/beheer/winkels", { fout: "invalid_input" });
  const { error } = await db.from("stores").update({ name }).eq("id", id);
  back("/beheer/winkels", error ? { fout: dbCode(error) } : { ok: "Winkel bewaard." });
}

export async function addTag(storeId: string, form: FormData) {
  const { db } = await requireAdmin();
  const uid = text(form, "uid").replace(/[^0-9a-f]/gi, "").toLowerCase();
  if (uid.length !== 14) back("/beheer/winkels", { fout: "invalid_input" });
  const { error } = await db.from("tags").insert({ store_id: storeId, uid });
  back("/beheer/winkels", error ? { fout: dbCode(error) } : { ok: "Tag gekoppeld." });
}

export async function saveTagRequired(form: FormData) {
  const { db, me } = await requireAdmin();
  const { error } = await db.from("companies").update({ tag_required: Boolean(form.get("tag_required")) }).eq("id", me.company_id);
  back("/beheer/winkels", error ? { fout: dbCode(error) } : { ok: "Instelling bewaard." });
}

export async function connectGoogle() {
  await requireAdmin();
  if (!googleConfigured()) back("/beheer/winkels", { fout: "google_missing" });
  const state = randomBytes(24).toString("base64url");
  (await cookies()).set("google_state", state, {
    httpOnly: true, secure: appUrl().startsWith("https:"), sameSite: "lax", maxAge: 600, path: "/beheer/google",
  });
  redirect(consentUrl(state));
}

/** Files already in the boss's Drive stay there. */
export async function disconnectGoogle() {
  const { me } = await requireAdmin();
  const { data, error } = await serviceClient().from("google_connections").delete().eq("company_id", me.company_id).select("refresh_token").maybeSingle();
  if (data) await revoke(data.refresh_token).catch((cause) => console.error("Google revoke failed:", cause));
  back("/beheer/winkels", error ? { fout: "unknown" } : { ok: "Google Drive is ontkoppeld." });
}
