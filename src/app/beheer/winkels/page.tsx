import type { Metadata } from "next";
import { CopyLink } from "@/components/copy-link";
import { Submit } from "@/components/submit";
import { Fold, Notice, Shell } from "@/components/ui";
import { requireAdmin } from "@/lib/auth";
import { googleConfigured } from "@/lib/google";
import { appUrl } from "@/lib/invites";
import { serviceClient } from "@/lib/supabase/service";
import { wallClock } from "@/lib/time";
import { addStore, addTag, connectGoogle, disconnectGoogle, renameStore, saveTagRequired } from "../actions";

export const metadata: Metadata = { title: "Instellingen" };

export default async function Stores({ searchParams }: PageProps<"/beheer/winkels">) {
  const { db, me } = await requireAdmin();
  const { fout, ok } = await searchParams;
  const [{ data: stores }, { data: company }, { data: google }, { count: waiting }] = await Promise.all([
    db.from("stores").select("*, tags(*)").order("name"),
    db.from("companies").select("tag_required").eq("id", me.company_id).single(),
    serviceClient().from("google_connections").select("account, sheet_id, last_backup_at, last_error").eq("company_id", me.company_id).maybeSingle(),
    serviceClient().from("sheet_outbox").select("*", { count: "exact", head: true }).eq("company_id", me.company_id).is("synced_at", null),
  ]);
  return (
    <Shell name={me.name} admin>
      <h1>Instellingen</h1>
      <Notice error={fout as string} ok={ok as string} />
        <section className="panel flex flex-col gap-3">
          <h2>Google Drive</h2>
          {google ? (
            <>
              <p>Verbonden{google.account && ` met ${google.account}`}. Elke registratie komt in je sheet en elke nacht komt er een back-up bij.</p>
              <p className="text-sm text-muted">
                {waiting ? `${waiting} registraties wachten nog op verzending. ` : "Alle registraties zijn verzonden. "}
                {google.last_backup_at ? `Laatste back-up: ${wallClock(google.last_backup_at).slice(0, 16)}.` : "Nog geen back-up gemaakt."}
              </p>
              {google.last_error && <p className="note bg-bad-bg text-bad">De laatste verzending mislukte. Blijft dit zo, ontkoppel dan en verbind opnieuw.</p>}
              <a className="btn self-start" href={`https://docs.google.com/spreadsheets/d/${google.sheet_id}`}>Sheet openen</a>
              <form action={disconnectGoogle}><Submit className="btn-quiet">Ontkoppelen</Submit></form>
            </>
          ) : googleConfigured() ? (
            <>
              <p className="text-sm text-muted">De app maakt een map met een sheet en back-ups in je Drive. Ze kan alleen bestanden zien die ze zelf maakte.</p>
              <form action={connectGoogle}><Submit>Verbind Google Drive</Submit></form>
            </>
          ) : <p className="text-sm text-muted">Deze koppeling is nog niet ingesteld op de server. Je kunt je gegevens al downloaden via Export.</p>}
        </section>
      <Fold title="Winkels">
        {stores?.map((s) => (
          <form key={s.id} action={renameStore.bind(null, s.id)} className="flex items-end gap-2">
            <label className="field grow">Naam<input name="name" required maxLength={100} defaultValue={s.name} /></label>
            <Submit className="btn-quiet">Bewaren</Submit>
          </form>
        ))}
        <form action={addStore} className="flex items-end gap-2 border-t border-line pt-4">
          <label className="field grow">Nieuwe winkel<input name="name" required maxLength={100} /></label>
          <Submit>Toevoegen</Submit>
        </form>
      </Fold>
      <Fold title="NFC-tags">
        <form action={saveTagRequired} className="flex flex-col gap-3">
          <label className="flex min-h-11 items-center gap-2">
            <input type="checkbox" name="tag_required" className="size-5" defaultChecked={company?.tag_required} />Klokken kan alleen met de tag in de winkel
          </label>
          <p className="text-sm text-muted">Staat dit uit, dan kunnen medewerkers overal klokken met de knoppen in de app.</p>
          <Submit className="btn-quiet self-start">Bewaren</Submit>
        </form>
        {stores?.map((s) => (
          <section key={s.id} className="flex flex-col gap-3 border-t border-line pt-4">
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
              <div className="note flex flex-col gap-2 bg-warn-bg text-warn">
                <p>Testmodus: schrijf deze link op een gewone NFC-tag. Wie de link bewaart, kan ook buiten de winkel klokken. Gebruik voor echt gebruik een NTAG 424 DNA.</p>
                <CopyLink label="Link voor de tag" link={`${appUrl()}/t/test?winkel=${s.id}`} />
              </div>
            )}
          </section>
        ))}
      </Fold>
    </Shell>
  );
}
