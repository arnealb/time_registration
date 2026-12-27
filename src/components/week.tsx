import { deviations, sum, type RosterRow, type Shift } from "@/lib/shifts";
import { STATUS_LABEL } from "@/lib/labels";
import { addDays, formatDate, formatDuration, timeOf } from "@/lib/time";

/** compact: only the days with hours or a remark. */
export function Week({ monday, shifts, roster, compact, noTotals }: { monday: string; shifts: Shift[]; roster: RosterRow[]; compact?: boolean; noTotals?: boolean }) {
  const days = Array.from({ length: 7 }, (_, i) => addDays(monday, i));
  const inWeek = shifts.filter((s) => days.includes(s.day));
  return (
    <section className="panel">
      {compact && !inWeek.length && <p className="text-muted">Nog geen uren.</p>}
      <ul className="divide-y divide-line">
        {days.map((day) => {
          const list = inWeek.filter((s) => s.day === day);
          const notes = [...list.flatMap((s) => s.issues), ...deviations(roster, day, list)];
          if (compact && !list.length && !notes.length) return null;
          return (
            <li key={day} className="flex flex-col gap-1 py-3 first:pt-0 last:pb-0">
              <div className="flex justify-between gap-4">
                <span className="font-medium first-letter:uppercase">{formatDate(day)}</span>
                <span className="tabular-nums">{list.length ? formatDuration(sum(list, "workedMs")) : "–"}</span>
              </div>
              {list.map((s) => (
                <p key={s.startEventId} className="text-sm tabular-nums text-muted">
                  {timeOf(s.start)} – {s.end ? timeOf(s.end) : STATUS_LABEL[s.status].toLowerCase()}
                  {s.breaks.length > 0 && ` · pauze ${s.breaks.map((b) => `${timeOf(b.start)}–${b.end ? timeOf(b.end) : "…"}`).join(", ")}`}
                </p>
              ))}
              {notes.length > 0 && <p className="text-sm text-warn">{notes.join(" · ")}</p>}
            </li>
          );
        })}
      </ul>
      {!noTotals && <dl className="mt-3 flex flex-wrap justify-between gap-2 border-t border-line pt-3">
        <div><dt className="text-sm text-muted">Gewerkt deze week</dt><dd className="text-xl font-semibold tabular-nums">{formatDuration(sum(inWeek, "workedMs"))}</dd></div>
        <div className="text-right"><dt className="text-sm text-muted">Pauze</dt><dd className="text-xl tabular-nums">{formatDuration(sum(inWeek, "breakMs"))}</dd></div>
      </dl>}
    </section>
  );
}
