import type { Metadata } from "next";
import Link from "next/link";
import { HoursList, PeriodNav, PerStore } from "@/components/hours";
import { Shell } from "@/components/ui";
import { requireAdmin } from "@/lib/auth";
import { STATUS_LABEL } from "@/lib/labels";
import { loadPeriod } from "@/lib/queries";
import { readPeriod } from "@/lib/period";
import { totalsOf } from "@/lib/shifts";
import { addDays, dayOf, formatDate, formatDuration, mondayOf, timeOf, today } from "@/lib/time";

export const metadata: Metadata = { title: "Overzicht" };

export default async function Overview({ searchParams }: PageProps<"/beheer">) {
  const { db, me } = await requireAdmin();
  const period = readPeriod(await searchParams);
  const [{ shifts, orphans }, selected, { data: employees }, { data: stores }] = await Promise.all([
    loadPeriod(db, addDays(today(), -60), today()),
    loadPeriod(db, period.from, period.to),
    db.from("employees").select("id, name, active").order("name"),
    db.from("stores").select("id, name"),
  ]);
  const name = new Map(employees?.map((e) => [e.id, e.name]));
  const running = shifts.filter((s) => s.status === "working" || s.status === "break");
  const problems = [
    ...shifts.filter((s) => s.issues.length).map((s) => ({ id: s.startEventId, employeeId: s.employeeId, day: s.day, text: s.issues.join(" · ") })),
    ...orphans.map((e) => ({ id: e.id, employeeId: e.employee_id, day: dayOf(e.occurred_at), text: `Registratie zonder start om ${timeOf(e.occurred_at)}` })),
  ].sort((a, b) => b.day.localeCompare(a.day));
  const total = totalsOf(selected.shifts);
  const rows = (employees ?? [])
    .map((e) => ({
      key: e.id, label: e.name, active: e.active, href: `/beheer/medewerkers/${e.id}?${period.query}`,
      totals: totalsOf(selected.shifts.filter((s) => s.employeeId === e.id)),
    }))
    .sort((a, b) => b.totals.workedMs - a.totals.workedMs);
  const present = rows.filter((r) => r.totals.days || r.totals.toCheck);
  const absent = rows.filter((r) => r.active && !present.includes(r));

  return (
    <Shell name={me.name} admin>
      <h1>Nu aan het werk</h1>
      {running.length ? (
        <ul className="grid gap-3 sm:grid-cols-2">
          {running.map((s) => (
            <li key={s.startEventId} className="panel">
              <p className="text-lg font-semibold">{name.get(s.employeeId)}</p>
              <p className={s.status === "break" ? "text-warn" : "text-brand"}>{STATUS_LABEL[s.status]}</p>
              <p className="text-sm tabular-nums text-muted">sinds {timeOf(s.start)} · {formatDuration(s.workedMs)} gewerkt</p>
            </li>
          ))}
        </ul>
      ) : <p className="text-muted">Er is niemand ingeklokt.</p>}
      {problems.length > 0 && (
        <section className="flex flex-col gap-3">
          <h2>Na te kijken</h2>
          <ul className="panel divide-y divide-line py-0">
            {problems.map((p) => (
              <li key={p.id} className="flex flex-wrap items-center justify-between gap-2 py-3">
                <span><b className="font-semibold">{name.get(p.employeeId)}</b>, {formatDate(p.day)}<br /><span className="text-sm text-warn">{p.text}</span></span>
                <Link className="btn-quiet" href={`/beheer/medewerkers/${p.employeeId}?week=${mondayOf(p.day)}`}>Nakijken</Link>
              </li>
            ))}
          </ul>
        </section>
      )}
      <section className="flex flex-col gap-3">
        <h2>Uren per medewerker</h2>
        <PeriodNav period={period} path="/beheer" />
        <div className="panel flex flex-col gap-2">
          <p className="flex items-baseline justify-between gap-4"><span>Samen gewerkt</span><span className="text-2xl font-semibold">{formatDuration(total.workedMs)}</span></p>
          <PerStore totals={total} stores={stores ?? []} />
          <HoursList rows={present} />
          {absent.length > 0 && <p className="border-t border-line pt-3 text-sm text-muted">Geen uren: {absent.map((r) => r.label).join(", ")}</p>}
        </div>
        {/* A plain link: the browser downloads the file instead of opening a page. */}
        <a className="btn-quiet self-start" href={`/beheer/export/csv?van=${period.from}&tot=${period.to}&soort=uren`}>Download deze {period.kind}</a>
      </section>
    </Shell>
  );
}
