import type { Metadata } from "next";
import Link from "next/link";
import { Shell } from "@/components/ui";
import { requireAdmin } from "@/lib/auth";
import { STATUS_LABEL } from "@/lib/labels";
import { loadPeriod } from "@/lib/queries";
import { addDays, dayOf, formatDate, formatDuration, mondayOf, timeOf, today } from "@/lib/time";

export const metadata: Metadata = { title: "Overzicht" };

export default async function Overview() {
  const { db, me } = await requireAdmin();
  const [{ shifts, orphans }, { data: employees }] = await Promise.all([
    loadPeriod(db, addDays(today(), -60), today()),
    db.from("employees").select("id, name"),
  ]);
  const name = new Map(employees?.map((e) => [e.id, e.name]));
  const running = shifts.filter((s) => s.status === "working" || s.status === "break");
  const problems = [
    ...shifts.filter((s) => s.issues.length).map((s) => ({ id: s.startEventId, employeeId: s.employeeId, day: s.day, text: s.issues.join(" · ") })),
    ...orphans.map((e) => ({ id: e.id, employeeId: e.employee_id, day: dayOf(e.occurred_at), text: `Registratie zonder start om ${timeOf(e.occurred_at)}` })),
  ].sort((a, b) => b.day.localeCompare(a.day));

  return (
    <Shell name={me.name} admin wide>
      <h1>Nu aan het werk</h1>
      {running.length ? (
        <ul className="grid gap-3 sm:grid-cols-2 lg:grid-cols-3">
          {running.map((s) => (
            <li key={s.startEventId} className="panel">
              <p className="text-lg font-semibold">{name.get(s.employeeId)}</p>
              <p className={s.status === "break" ? "text-warn" : "text-brand"}>{STATUS_LABEL[s.status]}</p>
              <p className="text-sm tabular-nums text-muted">sinds {timeOf(s.start)} · {formatDuration(s.workedMs)} gewerkt</p>
            </li>
          ))}
        </ul>
      ) : <p className="text-muted">Er is niemand ingeklokt.</p>}
      <section className="flex flex-col gap-3">
        <h2>Na te kijken</h2>
        {problems.length ? (
          <ul className="panel divide-y divide-line py-0">
            {problems.map((p) => (
              <li key={p.id} className="flex flex-wrap items-center justify-between gap-2 py-3">
                <span><b className="font-semibold">{name.get(p.employeeId)}</b>, {formatDate(p.day)}<br /><span className="text-sm text-warn">{p.text}</span></span>
                <Link className="btn-quiet" href={`/beheer/medewerkers/${p.employeeId}?week=${mondayOf(p.day)}`}>Nakijken</Link>
              </li>
            ))}
          </ul>
        ) : <p className="text-muted">Alle diensten van de laatste 60 dagen zijn in orde.</p>}
      </section>
    </Shell>
  );
}
