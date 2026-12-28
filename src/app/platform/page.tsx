import type { Metadata } from "next";
import Link from "next/link";
import { InviteButton } from "@/components/invite-button";
import { Submit } from "@/components/submit";
import { Fold, Notice } from "@/components/ui";
import { signOut } from "@/app/actions";
import { currentEmployee, requirePlatformAdmin } from "@/lib/auth";
import { serviceClient } from "@/lib/supabase/service";
import { dayOf, formatDate, today } from "@/lib/time";
import { addCompany, bossInviteLink, setCompanyActive } from "./actions";

export const metadata: Metadata = { title: "Platform" };

type Boss = { id: string; name: string; email: string | null; joined: boolean };
const QUIET_DAYS = 14;
const daysSince = (at: string) => Math.round((Date.parse(today()) - Date.parse(dayOf(at))) / 86_400_000);
const ago = (at: string) => { const n = daysSince(at); return n <= 0 ? "vandaag" : n === 1 ? "gisteren" : `${n} dagen geleden`; };
const count = (n: number, one: string, many: string) => `${n} ${n === 1 ? one : many}`;

export default async function Platform({ searchParams }: PageProps<"/platform">) {
  await requirePlatformAdmin();
  const { fout, ok, nieuw } = await searchParams;
  const [{ data, error }, employee] = await Promise.all([serviceClient().rpc("platform_overview"), currentEmployee()]);
  if (error) throw new Error(error.message);
  const companies = data.map((c) => {
    const bosses = c.bosses as Boss[];
    const attention = !c.active ? [] : [
      !bosses.some((b) => b.joined) && "Baas heeft nog geen account",
      c.google_failing && "Google Drive geeft fouten",
      bosses.some((b) => b.joined) && daysSince(c.last_clock ?? c.created_at) >= QUIET_DAYS && `Al ${daysSince(c.last_clock ?? c.created_at)} dagen niet geklokt`,
    ].filter((x) => typeof x === "string");
    return { ...c, bosses, attention };
  });
  const active = companies.filter((c) => c.active);
  const stopped = companies.filter((c) => !c.active);
  const stats = [
    ["Actieve bedrijven", active.length],
    ["Medewerkers", active.reduce((n, c) => n + c.employees, 0)],
    ["Klokten deze week", active.filter((c) => c.last_clock && daysSince(c.last_clock) < 7).length],
  ] as const;

  const card = (c: (typeof companies)[number]) => (
    <li key={c.id}>
      <details className="panel" open={c.bosses.some((b) => b.id === nieuw)}>
        <summary className="list-none text-ink">
          <span className="flex items-baseline justify-between gap-4">
            <span className="text-lg font-semibold">{c.name}</span>
            <span className="text-sm font-normal text-muted">{count(c.employees, "medewerker", "medewerkers")}</span>
          </span>
          <span className="block text-sm font-normal text-muted">
            {c.last_clock ? `Laatst geklokt ${ago(c.last_clock)}` : "Nog nooit geklokt"}
          </span>
          {c.attention.length > 0 && <span className="block text-sm font-normal text-warn">{c.attention.join(" · ")}</span>}
        </summary>
        <div className="mt-4 flex flex-col gap-4 border-t border-line pt-4">
          <p className="text-sm text-muted">
            Klant sinds {formatDate(dayOf(c.created_at), { day: "numeric", month: "long", year: "numeric" })} · {count(c.stores, "winkel", "winkels")} · Google Drive {c.google_connected ? "verbonden" : "niet verbonden"}
          </p>
          {c.bosses.map((b) => (
            <div key={b.id} className="flex flex-col gap-3">
              <p><b className="font-semibold">{b.name}</b>{b.email && <> · <a className="text-brand underline" href={`mailto:${b.email}`}>{b.email}</a></>}</p>
              {c.active && !b.joined && <InviteButton create={bossInviteLink.bind(null, b.id)} />}
              {c.active && b.joined && (
                <details><summary className="text-sm">Wachtwoord vergeten?</summary><div className="pt-3"><InviteButton create={bossInviteLink.bind(null, b.id)} /></div></details>
              )}
            </div>
          ))}
          {c.active ? (
            <details>
              <summary className="text-sm">Stopzetten</summary>
              <form action={setCompanyActive.bind(null, c.id, false)} className="flex flex-col gap-3 pt-3">
                <p className="text-sm">Niemand van {c.name} kan dan nog aanmelden of klokken. Alle registraties blijven bewaard en je kunt dit terugdraaien.</p>
                <Submit className="btn-quiet self-start text-bad">{c.name} stopzetten</Submit>
              </form>
            </details>
          ) : <form action={setCompanyActive.bind(null, c.id, true)}><Submit className="btn-quiet">Opnieuw activeren</Submit></form>}
        </div>
      </details>
    </li>
  );

  return (
    <div className="mx-auto flex min-h-dvh max-w-xl flex-col gap-6 px-4 py-4">
      <header className="flex min-h-11 items-center justify-between border-b border-line pb-2">
        <span className="font-medium">Platform</span>
        <div className="flex items-center gap-4 text-sm text-brand">
          {employee && <Link href={employee.me.role === "admin" ? "/beheer" : "/klok"} className="hover:underline">Mijn bedrijf</Link>}
          <form action={signOut}><button className="min-h-11 cursor-pointer hover:underline">Afmelden</button></form>
        </div>
      </header>
      <main className="flex flex-col gap-6 pb-10">
        <Notice error={fout as string} ok={(ok as string) ?? (nieuw ? "Bedrijf aangemaakt. Stuur de baas nu een uitnodiging." : null)} />
        <dl className="grid grid-cols-3 gap-4">
          {stats.map(([label, value]) => (
            <div key={label} className="flex flex-col-reverse justify-end"><dt className="text-sm text-muted">{label}</dt><dd className="text-3xl font-semibold">{value}</dd></div>
          ))}
        </dl>
        <section className="flex flex-col gap-3">
          <h1>Bedrijven</h1>
          {active.length ? <ul className="flex flex-col gap-3">{active.map(card)}</ul> : <p className="text-muted">Nog geen bedrijven.</p>}
        </section>
        <Fold title="Nieuw bedrijf" open={Boolean(fout)}>
          <form action={addCompany} className="flex flex-col gap-4">
            <label className="field">Naam van het bedrijf<input name="name" required maxLength={100} autoComplete="off" /></label>
            <label className="field">Eerste winkel of locatie<input name="store" required maxLength={100} autoComplete="off" /></label>
            <label className="field">Naam van de baas<input name="boss" required maxLength={100} autoComplete="off" /></label>
            <Submit>Bedrijf aanmaken</Submit>
          </form>
        </Fold>
        {stopped.length > 0 && <Fold title={`Stopgezet (${stopped.length})`}><ul className="flex flex-col gap-3">{stopped.map(card)}</ul></Fold>}
      </main>
    </div>
  );
}
