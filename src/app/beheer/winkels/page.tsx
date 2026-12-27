import type { Metadata } from "next";
import { Submit } from "@/components/submit";
import { Notice, Shell } from "@/components/ui";
import { requireAdmin } from "@/lib/auth";
import { googleConfigured } from "@/lib/google";
import { serviceClient } from "@/lib/supabase/service";
import { addStore, addTag, saveSheet } from "../actions";

export const metadata: Metadata = { title: "Winkels" };

export default async function Stores({ searchParams }: PageProps<"/beheer/winkels">) {
  const { db, me } = await requireAdmin();
  const { fout, ok } = await searchParams;
  const [{ data: stores }, { data: company }, { count: waiting }] = await Promise.all([
    db.from("stores").select("*, tags(*)").order("name"),
    db.from("companies").select("*").eq("id", me.company_id).single(),
    serviceClient().from("sheet_outbox").select("*", { count: "exact", head: true }).eq("company_id", me.company_id).is("synced_at", null),
  ]);
  return (
    <Shell name={me.name} admin wide>
      <h1>Winkels en tags</h1>
      <Notice error={fout as string} ok={ok as string} />
      <div className="grid items-start gap-6 lg:grid-cols-2">
        {stores?.map((s) => (
          <section key={s.id} className="panel flex flex-col gap-3">
            <h2>{s.name}</h2>
            <ul>
              {s.tags.map((t) => <li key={t.id} className="tabular-nums">Tag {t.uid.toUpperCase()} · {t.last_counter < 0 ? "nog niet gebruikt" : `teller ${t.last_counter}`}</li>)}
              {!s.tags.length && <li className="text-muted">Nog geen tag gekoppeld.</li>}
            </ul>
            <form action={addTag.bind(null, s.id)} className="flex flex-wrap items-end gap-2">
              <label className="field grow">UID van de tag<input name="uid" required placeholder="04 A1 B2 C3 D4 E5 F6" autoComplete="off" /></label>
              <Submit>Koppelen</Submit>
            </form>
            {process.env.ENABLE_TEST_TAP === "true" && (
              <p className="note bg-warn-bg text-warn">Testmodus staat aan. <a className="underline" href={`/t/test?winkel=${s.id}`}>Tik simuleren</a></p>
            )}
          </section>
        ))}
        <form action={addStore} className="panel flex flex-col gap-3">
          <h2>Winkel toevoegen</h2>
          <label className="field">Naam<input name="name" required maxLength={100} /></label>
          <Submit>Toevoegen</Submit>
        </form>
        <form action={saveSheet} className="panel flex flex-col gap-3">
          <h2>Google Sheet</h2>
          <p className="text-sm text-muted">
            {googleConfigured()
              ? `Deel de sheet als bewerker met ${process.env.GOOGLE_SERVICE_ACCOUNT_EMAIL}. Elke registratie komt er als nieuwe rij bij.`
              : "De koppeling met Google is nog niet ingesteld op de server."}
          </p>
          <label className="field">Link van de sheet<input name="sheet" defaultValue={company?.sheet_id ?? ""} autoComplete="off" /></label>
          <Submit>Bewaren</Submit>
          {company?.sheet_id && <p className="text-sm text-muted">{waiting ? `${waiting} registraties wachten nog op verzending.` : "Alles is verzonden."}</p>}
        </form>
      </div>
    </Shell>
  );
}
