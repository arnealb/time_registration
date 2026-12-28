// Runs against the local Supabase from `npm run db:start`. Only ever local: see tests/env.ts.
import { createClient } from "@supabase/supabase-js";
import { beforeAll, describe, expect, it } from "vitest";
import { createBackup } from "@/lib/backup";
import type { Database } from "@/lib/database.types";
import { createInvite, redeemInvite } from "@/lib/invites";
import { sendReminders } from "@/lib/nightly";
import { buildShifts } from "@/lib/shifts";
import { syncSheet } from "@/lib/sheet-sync";
import { serviceClient, type Db } from "@/lib/supabase/service";

const service = serviceClient();
const must = <T>({ data, error }: { data: T; error: { message: string } | null }): NonNullable<T> => {
  if (error || data == null) throw new Error(error?.message ?? "no data");
  return data;
};
type Person = { id: string; userId: string; db: Db };

async function person(company_id: string, name: string, role: "employee" | "admin"): Promise<Person> {
  const { id } = must(await service.from("employees").insert({ company_id, name, role }).select("id").single());
  const link = await createInvite(service, id);
  const login = { email: `${id}@example.com`, password: "a-long-password" };
  expect(await redeemInvite(service, link.split("/").pop()!, login.email, login.password)).toBeNull();
  const db = createClient<Database>(process.env.NEXT_PUBLIC_SUPABASE_URL!, process.env.NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY!, { auth: { persistSession: false } });
  const { data, error } = await db.auth.signInWithPassword(login);
  if (error) throw error;
  return { id, userId: data.user!.id, db };
}
async function shop(name: string) {
  const company = must(await service.from("companies").insert({ name }).select("id").single()).id;
  const store = must(await service.from("stores").insert({ company_id: company, name: "Winkel" }).select("id").single()).id;
  const uid = "04" + crypto.randomUUID().replaceAll("-", "").slice(0, 12);
  must(await service.from("tags").insert({ store_id: store, uid }).select("id").single());
  return { company, store, uid, admin: await person(company, "Baas", "admin"), jan: await person(company, "Jan", "employee") };
}
let a: Awaited<ReturnType<typeof shop>>;
let b: Awaited<ReturnType<typeof shop>>;
let counter = 0;
const tap = (who: Person, uid = a.uid, n = ++counter) => service.rpc("register_tap", { p_user: who.userId, p_tag_uid: uid, p_counter: n });
const press = async (who: Person, type: "start" | "break_start" | "break_end" | "stop") =>
  who.db.rpc("clock", { p_tap: must(await tap(who)), p_type: type });
const ago = (hours: number) => new Date(Date.now() - hours * 3_600_000).toISOString();

beforeAll(async () => {
  a = await shop("A");
  b = await shop("B");
}, 30_000);

describe("clocking", () => {
  it("records a full day and only allows actions that fit", async () => {
    expect((await press(a.jan, "stop")).error?.message).toBe("invalid_action");
    for (const type of ["start", "break_start", "break_end", "stop"] as const) expect((await press(a.jan, type)).error).toBeNull();
    expect((await press(a.jan, "break_end")).error?.message).toBe("invalid_action");
    expect((await a.jan.db.rpc("my_clock_state")).data).toBe("off");
  });
  it("rejects a saved link, an older link and another company's tag", async () => {
    expect((await tap(a.jan, a.uid, counter)).error?.message).toBe("reused_link");
    expect((await tap(a.jan, a.uid, 1)).error?.message).toBe("reused_link");
    expect((await tap(b.jan, a.uid, counter + 1)).error?.message).toBe("unknown_tag");
  });
  it("accepts one of two simultaneous uses of the same link", async () => {
    const n = ++counter;
    const results = await Promise.all([tap(a.jan, a.uid, n), tap(a.admin, a.uid, n)]);
    expect(results.filter((r) => !r.error)).toHaveLength(1);
  });
  it("allows one action per tap, only by the person who tapped, only in time", async () => {
    const id = must(await tap(a.jan));
    expect((await a.admin.db.rpc("clock", { p_tap: id, p_type: "start" })).error?.message).toBe("tap_expired");
    const both = await Promise.all([1, 2].map(() => a.jan.db.rpc("clock", { p_tap: id, p_type: "start" })));
    expect(both.filter((r) => !r.error)).toHaveLength(1);
    const late = must(await tap(a.jan));
    await service.from("taps").update({ expires_at: ago(0.01) }).eq("id", late);
    expect((await a.jan.db.rpc("clock", { p_tap: late, p_type: "stop" })).error?.message).toBe("tap_expired");
    expect((await press(a.jan, "stop")).error).toBeNull();
  });
  it("starts a new shift after a forgotten clock-out", async () => {
    const eva = await person(a.company, "Eva", "employee");
    must(await a.admin.db.rpc("admin_record_event", { p_employee: eva.id, p_store: a.store, p_type: "start", p_occurred_at: ago(20), p_reason: "test" }));
    expect((await eva.db.rpc("my_clock_state")).data).toBe("off");
    expect((await press(eva, "start")).error).toBeNull();
  });
  it("treats a shift as over after a stop, also when break entries come later", async () => {
    const bo = await person(a.company, "Bo", "employee");
    const entries = [["start", 5], ["stop", 3], ["break_start", 2], ["break_end", 1]] as const;
    for (const [p_type, hours] of entries) {
      must(await a.admin.db.rpc("admin_record_event", { p_employee: bo.id, p_store: a.store, p_type, p_occurred_at: ago(hours), p_reason: "test" }));
    }
    expect((await bo.db.rpc("my_clock_state")).data).toBe("off");
  });
});

describe("clocking with buttons", () => {
  it("works without a tag until the boss requires one", async () => {
    const button = (p_type: "start" | "break_start" | "break_end" | "stop", p_store?: string) => b.jan.db.rpc("clock_in_app", { p_type, p_store });
    expect((await button("stop")).error?.message).toBe("invalid_action");
    expect((await button("start", a.store)).error?.message).toBe("unknown_store");
    const both = await Promise.all([button("start", b.store), button("start", b.store)]);
    expect(both.filter((r) => !r.error)).toHaveLength(1);
    for (const type of ["break_start", "break_end"] as const) expect((await button(type)).error).toBeNull();
    // Employees cannot change the setting, the boss can.
    await b.jan.db.from("companies").update({ tag_required: true }).eq("id", b.company);
    expect((await button("stop")).error).toBeNull();
    await b.admin.db.from("companies").update({ tag_required: true }).eq("id", b.company);
    expect((await button("start", b.store)).error?.message).toBe("tag_required");
    const log = must(await b.jan.db.from("events").select("source, store_id"));
    expect(log).toHaveLength(4);
    expect(log.every((e) => e.source === "app" && e.store_id === b.store)).toBe(true);
    await b.admin.db.from("companies").update({ name: "hacked" } as never).eq("id", b.company);
    expect(must(await service.from("companies").select("name").eq("id", b.company).single()).name).toBe("B");
  });
});

describe("append-only events", () => {
  it("blocks update and delete, also for the server key", async () => {
    const { id } = must(await service.from("events").select("id").limit(1).single());
    for (const db of [service, a.admin.db, a.jan.db]) {
      expect((await db.from("events").update({ reason: "x" }).eq("id", id)).error).not.toBeNull();
      expect((await db.from("events").delete().eq("id", id)).error).not.toBeNull();
    }
  });
  it("keeps the original after a correction, and corrects it only once", async () => {
    const piet = await person(a.company, "Piet", "employee");
    const add = (p_type: "start" | "stop", hours: number, extra = {}) => a.admin.db.rpc("admin_record_event",
      { p_employee: piet.id, p_store: a.store, p_type, p_occurred_at: ago(hours), p_reason: "vergeten", ...extra });
    must(await add("start", 10));
    const wrong = must(await add("stop", 1));
    must(await add("stop", 2, { p_replaces: wrong }));
    expect((await add("stop", 3, { p_replaces: wrong })).error?.message).toBe("already_replaced");
    const log = must(await piet.db.from("event_log").select("*"));
    expect(log).toHaveLength(3);
    expect(log.find((e) => e.id === wrong)).toMatchObject({ superseded: true, voided: false });
    const [shift] = buildShifts(log as never).shifts;
    expect(Math.round(shift!.workedMs / 3_600_000)).toBe(8);
  });
  it("requires a reason and refuses the future", async () => {
    const base = { p_employee: a.jan.id, p_store: a.store, p_type: "start" as const };
    expect((await a.admin.db.rpc("admin_record_event", { ...base, p_occurred_at: ago(1), p_reason: " " })).error?.message).toBe("reason_required");
    expect((await a.admin.db.rpc("admin_record_event", { ...base, p_occurred_at: ago(-1), p_reason: "x" })).error?.message).toBe("in_the_future");
  });
});

describe("access", () => {
  it("shows employees only themselves and admins only their company", async () => {
    expect(new Set(must(await a.jan.db.from("event_log").select("employee_id")).map((e) => e.employee_id))).toEqual(new Set([a.jan.id]));
    expect(must(await a.jan.db.from("employees").select("id"))).toEqual([{ id: a.jan.id }]);
    expect(must(await a.jan.db.from("tags").select("id"))).toEqual([]);
    expect(new Set(must(await a.admin.db.from("event_log").select("company_id")).map((e) => e.company_id))).toEqual(new Set([a.company]));
    expect(new Set(must(await b.admin.db.from("event_log").select("company_id")).map((e) => e.company_id))).toEqual(new Set([b.company]));
    expect(must(await b.admin.db.from("employees").select("id"))).toHaveLength(2);
  });
  it("stops employees and other admins from changing things", async () => {
    const entry = { p_store: a.store, p_type: "start" as const, p_occurred_at: ago(1), p_reason: "x" };
    expect((await a.jan.db.rpc("admin_record_event", { p_employee: a.jan.id, ...entry })).error).not.toBeNull();
    expect((await b.admin.db.rpc("admin_record_event", { p_employee: a.jan.id, ...entry })).error).not.toBeNull();
    expect((await b.admin.db.rpc("admin_record_event", { p_employee: b.jan.id, ...entry })).error).not.toBeNull(); // store of A
    await a.jan.db.from("employees").update({ role: "admin" }).eq("id", a.jan.id);
    expect(must(await service.from("employees").select("role").eq("id", a.jan.id).single()).role).toBe("employee");
    expect((await a.jan.db.from("events").insert({} as never)).error).not.toBeNull();
    expect((await a.admin.db.from("employees").insert({ company_id: b.company, name: "x" })).error).not.toBeNull();
    expect((await a.admin.db.from("rosters").insert({ employee_id: b.jan.id, weekday: 1, valid_from: "2026-01-01" })).error).not.toBeNull();
    expect((await a.admin.db.from("tags").insert({ store_id: b.store, uid: "04aaaaaaaaaaaa" })).error).not.toBeNull();
  });
  it("lets only the shop's own boss rename a store", async () => {
    for (const db of [a.jan.db, b.admin.db]) await db.from("stores").update({ name: "nee" }).eq("id", a.store);
    expect(must(await service.from("stores").select("name").eq("id", a.store).single()).name).toBe("Winkel");
    await a.admin.db.from("stores").update({ name: "Zoute" }).eq("id", a.store);
    expect(must(await service.from("stores").select("name").eq("id", a.store).single()).name).toBe("Zoute");
  });
  it("keeps server functions and tables away from the browser key", async () => {
    expect((await a.jan.db.rpc("register_tap", { p_user: a.jan.userId, p_tag_uid: a.uid, p_counter: 99999 })).error).not.toBeNull();
    expect((await a.jan.db.rpc("claim_sheet_rows", { p_company: a.company })).error).not.toBeNull();
    for (const table of ["google_connections", "invites", "taps", "sheet_outbox", "reminders"] as const) {
      expect((await a.admin.db.from(table).select("*")).error).not.toBeNull();
    }
    const anonymous = createClient<Database>(process.env.NEXT_PUBLIC_SUPABASE_URL!, process.env.NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY!);
    expect((await anonymous.from("employees").select("*")).error).not.toBeNull();
    expect((await anonymous.auth.signUp({ email: "x@example.com", password: "a-long-password-1" })).error).not.toBeNull();
  });
  it("uses an invite once and cuts off an inactive employee", async () => {
    const { id } = must(await service.from("employees").insert({ company_id: a.company, name: "Tom" }).select("id").single());
    const token = (await createInvite(service, id)).split("/").pop()!;
    // A refused e-mail address leaves the invite usable.
    expect(await redeemInvite(service, token, `${a.jan.id}@example.com`, "a-long-password")).toBe("email_exists");
    const results = await Promise.all([1, 2].map(() => redeemInvite(service, token, `${id}@example.com`, "a-long-password")));
    expect(results.toSorted()).toEqual(["invite_expired", null]);
    const again = (await createInvite(service, id)).split("/").pop()!;
    expect(await redeemInvite(service, again, `${id}@example.com`, "another-password")).toBeNull();
    const browser = createClient<Database>(process.env.NEXT_PUBLIC_SUPABASE_URL!, process.env.NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY!, { auth: { persistSession: false } });
    expect((await browser.auth.signInWithPassword({ email: `${id}@example.com`, password: "a-long-password" })).error).not.toBeNull();
    expect((await browser.auth.signInWithPassword({ email: `${id}@example.com`, password: "another-password" })).error).toBeNull();
    const lies = await person(a.company, "Lies", "employee");
    await service.from("employees").update({ active: false }).eq("id", lies.id);
    expect(must(await lies.db.from("employees").select("id"))).toEqual([]);
    expect((await tap(lies)).error?.message).toBe("not_an_employee");
  });
});

describe("platform", () => {
  it("creates a company at once and shows only counts and bosses", async () => {
    const boss = must(await service.rpc("create_company", { p_name: "C", p_store: "Een", p_boss: "Baas C" }));
    expect((await service.rpc("create_company", { p_name: "Half", p_store: " ", p_boss: "x" })).error).not.toBeNull();
    const list = must(await service.rpc("platform_overview"));
    expect(list.find((c) => c.name === "Half")).toBeUndefined();
    expect(list.find((c) => c.name === "C")).toMatchObject({ employees: 1, stores: 1, last_clock: null, bosses: [{ id: boss, joined: false }] });
  });
  it("is closed to bosses and employees", async () => {
    for (const { db, userId } of [a.admin, a.jan]) {
      expect((await db.rpc("platform_overview")).error).not.toBeNull();
      expect((await db.rpc("create_company", { p_name: "x", p_store: "x", p_boss: "x" })).error).not.toBeNull();
      expect((await db.from("platform_admins").insert({ user_id: userId })).error).not.toBeNull();
    }
    expect((await a.admin.db.from("companies").update({ active: false } as never).eq("id", a.company)).error).not.toBeNull();
  });
  it("shuts out everyone of a stopped company and keeps the records", async () => {
    const d = await shop("D");
    const start = () => d.jan.db.rpc("clock_in_app", { p_type: "start", p_store: d.store });
    must(await start());
    await service.from("companies").update({ active: false }).eq("id", d.company);
    expect((await d.jan.db.rpc("clock_in_app", { p_type: "stop" })).error?.message).toBe("not_an_employee");
    expect(must(await d.admin.db.from("event_log").select("id"))).toEqual([]);
    expect(must(await d.admin.db.from("employees").select("id"))).toEqual([]);
    expect(must(await service.from("events").select("id").eq("company_id", d.company))).toHaveLength(1);
    await service.from("companies").update({ active: true }).eq("id", d.company);
    expect((await d.jan.db.rpc("clock_in_app", { p_type: "stop" })).error).toBeNull();
  });
});

describe("jobs", () => {
  it("sends each event to the sheet once and retries after a failure", async () => {
    expect(await syncSheet(service, a.company, async () => { throw new Error("not connected"); })).toBe(0);
    must(await service.from("google_connections").insert({ company_id: a.company, refresh_token: "t", folder_id: "f", sheet_id: "s" }).select().single());
    const { count } = await service.from("events").select("*", { count: "exact", head: true }).eq("company_id", a.company);
    await expect(syncSheet(service, a.company, async () => { throw new Error("Google down"); })).rejects.toThrow("Google down");
    const rows: string[][] = [];
    await syncSheet(service, a.company, async (_id, batch) => { rows.push(...batch); });
    expect(rows).toHaveLength(count!);
    expect(new Set(rows.map((r) => r[0])).size).toBe(count);
    expect(await syncSheet(service, a.company, async () => { throw new Error("nothing to send"); })).toBe(0);
  });
  it("reminds once per open shift", async () => {
    const sofie = await person(a.company, "Sofie", "employee");
    await service.from("employees").update({ email: "sofie@example.com" }).eq("id", sofie.id);
    must(await a.admin.db.rpc("admin_record_event", { p_employee: sofie.id, p_store: a.store, p_type: "start", p_occurred_at: ago(9), p_reason: "test" }));
    const sent: string[] = [];
    const send = async (to: string) => { sent.push(to); };
    await sendReminders(service, send);
    await sendReminders(service, send);
    expect(sent.filter((to) => to === "sofie@example.com")).toHaveLength(1);
    expect(new Set(sent).size).toBe(2); // Eva also has open shifts
  });
  it("puts every event in the backup", async () => {
    const backup = await createBackup(service);
    const { count } = await service.from("events").select("*", { count: "exact", head: true });
    expect(backup.tables.events).toHaveLength(count!);
    const own = await createBackup(service, b.company);
    expect(own.tables.companies.map((c) => c.id)).toEqual([b.company]);
    expect([own.tables.stores.length, own.tables.tags.length, own.tables.employees.length, own.tables.events.length]).toEqual([1, 1, 2, 4]);
    expect(Object.keys(own.tables.tags[0]!)).not.toContain("stores");
  });
});
