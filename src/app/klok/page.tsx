import type { Metadata } from "next";
import { revalidatePath } from "next/cache";
import { redirect } from "next/navigation";
import { after } from "next/server";
import { Countdown } from "@/components/countdown";
import { Submit } from "@/components/submit";
import { Notice, Shell } from "@/components/ui";
import { requireEmployee } from "@/lib/auth";
import { errorCode, EVENT_TYPES } from "@/lib/labels";
import { syncSheet } from "@/lib/sheet-sync";
import type { EventType } from "@/lib/shifts";
import { serviceClient } from "@/lib/supabase/service";
import { timeOf } from "@/lib/time";

export const metadata: Metadata = { title: "Klok" };

const ACTIONS: Record<string, [EventType, string][]> = {
  off: [["start", "Start"]],
  working: [["break_start", "Pauze"], ["stop", "Stop"]],
  break: [["break_end", "Hervat"]],
};
const STATE_TEXT: Record<string, string> = { off: "Je bent niet ingeklokt", working: "Je bent aan het werk", break: "Je hebt pauze" };
const DONE_TEXT: Record<EventType, string> = { start: "Gestart om", break_start: "Pauze begonnen om", break_end: "Hervat om", stop: "Gestopt om" };

async function clock(tapId: string, type: EventType) {
  "use server";
  const { db, me } = await requireEmployee();
  if (!EVENT_TYPES.includes(type)) redirect("/klok?fout=invalid_action");
  const { data, error } = await db.rpc("clock", { p_tap: tapId, p_type: type });
  if (error) redirect(`/klok?fout=${errorCode(error.message)}`);
  after(() => syncSheet(serviceClient(), me.company_id).catch((cause) => console.error("sheet sync failed:", cause)));
  revalidatePath("/", "layout");
  redirect(`/klok?ok=${data}`);
}

export default async function Clock({ searchParams }: PageProps<"/klok">) {
  const { db, me } = await requireEmployee();
  const { fout, ok } = await searchParams;
  const [{ data: state, error }, { data: tap }, { data: last }] = await Promise.all([
    db.rpc("my_clock_state"),
    serviceClient().from("taps").select("id, expires_at, stores(name)").eq("employee_id", me.id)
      .is("used_at", null).gt("expires_at", new Date().toISOString())
      .order("created_at", { ascending: false }).limit(1).maybeSingle(),
    typeof ok === "string" && /^[0-9a-f-]{36}$/.test(ok)
      ? db.from("events").select("type, occurred_at").eq("id", ok).maybeSingle()
      : Promise.resolve({ data: null }),
  ]);
  if (error) throw new Error(error.message);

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
      {tap ? (
        <div className="flex flex-col gap-4">
          {ACTIONS[state ?? "off"]!.map(([type, label]) => (
            <form key={type} action={clock.bind(null, tap.id, type)}>
              <Submit className="btn-big">{label}</Submit>
            </form>
          ))}
          <p className="text-center text-sm text-muted">
            <Countdown key={tap.id} seconds={Math.max(1, Math.ceil((Date.parse(tap.expires_at) - Date.now()) / 1000))} />
          </p>
        </div>
      ) : (
        <p className="panel text-center">Hou je telefoon tegen de tag in de winkel om {state === "off" ? "te starten" : "verder te gaan"}.</p>
      )}
    </Shell>
  );
}
