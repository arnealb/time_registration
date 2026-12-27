import type { Metadata } from "next";
import { revalidatePath } from "next/cache";
import Link from "next/link";
import { redirect } from "next/navigation";
import { after } from "next/server";
import { Countdown } from "@/components/countdown";
import { Submit } from "@/components/submit";
import { Week } from "@/components/week";
import { Notice, Shell } from "@/components/ui";
import { requireEmployee } from "@/lib/auth";
import { errorCode, EVENT_TYPES } from "@/lib/labels";
import { loadPeriod } from "@/lib/queries";
import { syncSheet } from "@/lib/sheet-sync";
import type { EventType } from "@/lib/shifts";
import { serviceClient } from "@/lib/supabase/service";
import { addDays, mondayOf, timeOf, today } from "@/lib/time";

export const metadata: Metadata = { title: "Klok" };

const ACTIONS: Record<string, [EventType, string][]> = {
  off: [["start", "Start"]],
  working: [["break_start", "Pauze"], ["stop", "Stop"]],
  break: [["break_end", "Hervat"]],
};
const STATE_TEXT: Record<string, string> = { off: "Je bent niet ingeklokt", working: "Je bent aan het werk", break: "Je hebt pauze" };
const DONE_TEXT: Record<EventType, string> = { start: "Gestart om", break_start: "Pauze begonnen om", break_end: "Hervat om", stop: "Gestopt om" };

async function clock(tapId: string | null, type: EventType, form: FormData) {
  "use server";
  const { db, me } = await requireEmployee();
  if (!EVENT_TYPES.includes(type)) redirect("/klok?fout=invalid_action");
  const store = String(form.get("store") ?? "");
  const { data, error } = tapId
    ? await db.rpc("clock", { p_tap: tapId, p_type: type })
    : await db.rpc("clock_in_app", { p_type: type, ...(store ? { p_store: store } : {}) });
  if (error) redirect(`/klok?fout=${errorCode(error.message)}`);
  after(() => syncSheet(serviceClient(), me.company_id).catch((cause) => console.error("sheet sync failed:", cause)));
  revalidatePath("/", "layout");
  redirect(`/klok?ok=${data}`);
}

export default async function Clock({ searchParams }: PageProps<"/klok">) {
  const { db, me } = await requireEmployee();
  const { fout, ok } = await searchParams;
  const monday = mondayOf(today());
  const [{ data: state, error }, { data: tap }, { data: last }, { data: company }, { data: stores }, { shifts }] = await Promise.all([
    db.rpc("my_clock_state"),
    serviceClient().from("taps").select("id, expires_at, stores(name)").eq("employee_id", me.id)
      .is("used_at", null).gt("expires_at", new Date().toISOString())
      .order("created_at", { ascending: false }).limit(1).maybeSingle(),
    typeof ok === "string" && /^[0-9a-f-]{36}$/.test(ok)
      ? db.from("events").select("type, occurred_at").eq("id", ok).maybeSingle()
      : Promise.resolve({ data: null }),
    db.from("companies").select("tag_required").eq("id", me.company_id).single(),
    db.from("stores").select("id, name").order("name"),
    loadPeriod(db, monday, addDays(monday, 6), me.id),
  ]);
  if (error) throw new Error(error.message);
  const canClock = tap || company?.tag_required === false;

  return (
    <Shell name={me.name} admin={me.role === "admin"}>
      <Notice error={typeof fout === "string" && !tap ? fout : undefined} />
      {last && !tap && (
        <section role="status" className="rounded-2xl bg-brand px-6 py-8 text-center text-white">
          <p className="text-lg">{DONE_TEXT[last.type]}</p>
          <p className="text-6xl font-semibold tabular-nums">{timeOf(last.occurred_at)}</p>
        </section>
      )}
      <div className="text-center">
        <h1>{STATE_TEXT[state ?? "off"]}</h1>
        {tap && <p className="text-muted">{tap.stores?.name}</p>}
      </div>
      {canClock ? (
        <div className="flex flex-col gap-4">
          {ACTIONS[state ?? "off"]!.map(([type, label]) => (
            <form key={type} action={clock.bind(null, tap?.id ?? null, type)} className="flex flex-col gap-4">
              {!tap && type === "start" && (stores?.length === 1
                ? <input type="hidden" name="store" value={stores[0]!.id} />
                : <label className="field">Winkel<select name="store">{stores?.map((s) => <option key={s.id} value={s.id}>{s.name}</option>)}</select></label>)}
              <Submit className={type === "break_start" ? "btn-big btn-big-quiet" : "btn-big"}>{label}</Submit>
            </form>
          ))}
          {tap && (
            <p className="text-center text-sm text-muted">
              <Countdown key={tap.id} seconds={Math.max(1, Math.ceil((Date.parse(tap.expires_at) - Date.now()) / 1000))} />
            </p>
          )}
        </div>
      ) : (
        <p className="panel text-center">Hou je telefoon tegen de tag in de winkel om {state === "off" ? "te starten" : "verder te gaan"}.</p>
      )}
      <section className="flex flex-col gap-3">
        <h2>Deze week</h2>
        <Week monday={monday} shifts={shifts} roster={[]} compact />
        <div className="flex justify-between text-sm text-brand">
          <Link href="/uren" className="underline">Vorige weken</Link>
          <Link href="/privacy" className="underline">Privacy</Link>
        </div>
      </section>
    </Shell>
  );
}
