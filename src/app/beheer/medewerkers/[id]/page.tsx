import type { Metadata } from "next";
import { notFound } from "next/navigation";
import { HoursList, PeriodNav, PerStore, TotalsRow } from "@/components/hours";
import { InviteButton } from "@/components/invite-button";
import { Submit } from "@/components/submit";
import { Fold, Notice, Shell } from "@/components/ui";
import { Week } from "@/components/week";
import { requireAdmin } from "@/lib/auth";
import { EVENT_TYPES, SOURCE_LABEL, TYPE_LABEL } from "@/lib/labels";
import { loadPeriod, type EventRow } from "@/lib/queries";
import { readPeriod, weeksIn } from "@/lib/period";
import { plannedFor, totalsOf } from "@/lib/shifts";
import { addDays, dayOf, formatDate, mondayOf, timeOf, today, WEEKDAYS } from "@/lib/time";
import { inviteLink, recordEvent, saveRoster, signOutDevices, updateEmployee } from "../../actions";

export const metadata: Metadata = { title: "Medewerker" };
type Store = { id: string; name: string };

function EventFields({ stores, event }: { stores: Store[]; event?: EventRow }) {
  return (
    <div className="grid gap-3 sm:grid-cols-2">
      <label className="field">Wat<select name="type" defaultValue={event?.type ?? "stop"}>
        {EVENT_TYPES.map((t) => <option key={t} value={t}>{TYPE_LABEL[t]}</option>)}
      </select></label>
      <label className="field">Winkel<select name="store" defaultValue={event?.store_id}>
        {stores.map((s) => <option key={s.id} value={s.id}>{s.name}</option>)}
      </select></label>
      <label className="field">Datum<input type="date" name="date" required max={today()} defaultValue={event ? dayOf(event.occurred_at) : today()} /></label>
      <label className="field">Uur<input type="time" name="time" required defaultValue={event && timeOf(event.occurred_at)} /></label>
      <label className="field sm:col-span-2">Reden<input name="reason" required maxLength={300} placeholder="Bijvoorbeeld: vergeten uit te klokken" /></label>
    </div>
  );
}

export default async function Employee({ params, searchParams }: PageProps<"/beheer/medewerkers/[id]">) {
  const { db, me } = await requireAdmin();
  const { id } = await params;
  const { week, maand, fout, ok } = await searchParams;
  if (!/^[0-9a-f-]{36}$/.test(id)) notFound();
  const range = readPeriod({ week, maand });
  const monday = range.from;
  const [{ data: employee }, { data: stores }, { data: roster }, { data: people }, period] = await Promise.all([
    db.from("employees").select("*").eq("id", id).maybeSingle(),
    db.from("stores").select("id, name").order("name"),
    db.from("rosters").select("*").eq("employee_id", id),
    db.from("employees").select("id, name"),
    loadPeriod(db, range.from, range.to, id),
  ]);
  if (!employee) notFound();
  const totals = totalsOf(period.shifts);
  const short = { day: "numeric", month: "short" } as const;
  const author = new Map(people?.map((p) => [p.id, p.name]));

  return (
    <Shell name={me.name} admin>
      <h1>{employee.name}</h1>
      <Notice error={fout as string} ok={ok as string} />
      {!employee.user_id && (
        <section className="panel flex flex-col gap-3">
          <h2>Uitnodigen</h2>
          <p className="text-sm text-muted">Met de link kiest {employee.name} zelf een e-mailadres en wachtwoord.</p>
          {employee.active ? <InviteButton create={inviteLink.bind(null, id)} /> : <p className="text-muted">Deze medewerker is niet actief.</p>}
        </section>
      )}
      <PeriodNav period={range} path={`/beheer/medewerkers/${id}`} />
      <section className="panel flex flex-col gap-3">
        <TotalsRow totals={totals} />
        <PerStore totals={totals} stores={stores ?? []} />
        {range.kind === "maand" && (
          <HoursList rows={weeksIn(range).filter((w) => w.from <= today()).map((w) => ({
            key: w.monday, label: `${formatDate(w.from, short)} – ${formatDate(w.to, short)}`,
            href: `/beheer/medewerkers/${id}?week=${w.monday}`,
            totals: totalsOf(period.shifts.filter((s) => s.day >= w.from && s.day <= w.to)),
          }))} />
        )}
      </section>
      {range.kind === "week" && <Week monday={monday} shifts={period.shifts} roster={roster ?? []} compact noTotals />}
      {range.kind === "week" && <Fold title="Uren aanpassen" open={Boolean(ok || fout) && typeof week === "string"}>
          <ul className="divide-y divide-line">
            {period.events.map((e) => {
              const gone = e.voided || e.superseded;
              return (
                <li key={e.id} className="py-3">
                  <div className={gone ? "text-muted line-through" : ""}>
                    <span className="tabular-nums">{formatDate(dayOf(e.occurred_at), { weekday: "short", day: "numeric", month: "short" })} {timeOf(e.occurred_at)}</span> · {TYPE_LABEL[e.type]}
                  </div>
                  <p className="text-sm text-muted">
                    {e.voided ? "Annulering" : e.superseded ? "Vervangen of geannuleerd" : e.replaces_id ? "Correctie" : e.source === "admin" ? "Toegevoegd" : `Via ${SOURCE_LABEL[e.source]}`}
                    {e.reason && ` door ${author.get(e.created_by) ?? "beheerder"}: ${e.reason}`}
                  </p>
                  {!gone && (
                    <details className="mt-1 text-sm">
                      <summary>Corrigeren</summary>
                      <form action={recordEvent.bind(null, id, monday, e.id)} className="flex flex-col gap-3 pt-3">
                        <EventFields stores={stores ?? []} event={e} />
                        <div className="flex flex-wrap gap-2">
                          <Submit name="intent" value="correct">Correctie bewaren</Submit>
                          <Submit name="intent" value="void" className="btn-quiet text-bad">Registratie annuleren</Submit>
                        </div>
                      </form>
                    </details>
                  )}
                </li>
              );
            })}
            {!period.events.length && <li className="py-3 text-muted">Geen registraties in deze week.</li>}
          </ul>
          <details>
            <summary>Registratie toevoegen</summary>
            <form action={recordEvent.bind(null, id, monday, null)} className="flex flex-col gap-3 pt-3">
              <EventFields stores={stores ?? []} />
              <Submit>Toevoegen</Submit>
            </form>
          </details>
      </Fold>}
      <Fold title="Uurrooster">
          <form action={saveRoster.bind(null, id)} className="flex flex-col gap-3">
            <table>
              <thead><tr><th>Dag</th><th>Van</th><th>Tot</th></tr></thead>
              <tbody>
                {WEEKDAYS.map((day, i) => {
                  const plan = plannedFor(roster ?? [], addDays(mondayOf(today()), i));
                  const input = "min-h-11 w-full rounded-lg border border-line px-2 text-base";
                  return (
                    <tr key={day}>
                      <td className="align-middle">{day}</td>
                      <td><input className={input} type="time" name={`start_${i + 1}`} aria-label={`${day} van`} defaultValue={plan?.planned_start?.slice(0, 5)} /></td>
                      <td><input className={input} type="time" name={`end_${i + 1}`} aria-label={`${day} tot`} defaultValue={plan?.planned_end?.slice(0, 5)} /></td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
            <p className="text-sm text-muted">Laat een vrije dag leeg.</p>
            <label className="field">Geldig vanaf<input type="date" name="valid_from" required defaultValue={mondayOf(today())} /></label>
            <Submit>Uurrooster bewaren</Submit>
          </form>
      </Fold>
      <Fold title="Gegevens en login">
          <form action={updateEmployee.bind(null, id)} className="flex flex-col gap-3">
            <label className="field">Naam<input name="name" required maxLength={100} defaultValue={employee.name} /></label>
            <label className="field">E-mail voor herinneringen<input name="email" type="email" defaultValue={employee.email ?? ""} /></label>
            <label className="flex min-h-11 items-center gap-2"><input type="checkbox" name="admin" className="size-5" defaultChecked={employee.role === "admin"} />Is beheerder</label>
            <label className="flex min-h-11 items-center gap-2"><input type="checkbox" name="active" className="size-5" defaultChecked={employee.active} />Actief</label>
            <Submit>Bewaren</Submit>
          </form>
        {employee.user_id && employee.active && (
          <div className="flex flex-col gap-3 border-t border-line pt-4">
            <p className="text-sm">Wachtwoord vergeten? Stuur een nieuwe link om er een te kiezen.</p>
            <InviteButton create={inviteLink.bind(null, id)} />
          </div>
        )}
            {employee.user_id && (
              <details className="border-t border-line pt-4">
                <summary>Telefoon kwijt?</summary>
                <form action={signOutDevices.bind(null, id)} className="flex flex-col gap-3 pt-3">
                  <p className="text-sm">Dit meldt alle toestellen van {employee.name} af en verwijdert de login. Registraties blijven bewaard. Daarna is een nieuwe uitnodiging nodig{id === me.id && ", ook voor jezelf: een andere beheerder moet die dan sturen"}.</p>
                  <Submit className="btn-quiet self-start text-bad">Alle toestellen afmelden</Submit>
                </form>
              </details>
            )}
      </Fold>
    </Shell>
  );
}
