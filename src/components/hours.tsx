import Link from "next/link";
import type { Period } from "@/lib/period";
import type { Totals } from "@/lib/shifts";
import { formatDuration } from "@/lib/time";

export function PeriodNav({ period, path }: { period: Period; path: string }) {
  const tab = "flex min-h-11 items-center rounded-md px-4 font-medium";
  return (
    <div className="flex flex-col gap-3">
      <div className="flex self-start rounded-lg border border-line bg-white p-0.5">
        {([["week", "Week", period.asWeek], ["maand", "Maand", period.asMonth]] as const).map(([kind, label, query]) => (
          <Link key={kind} href={`${path}?${query}`} scroll={false} aria-current={period.kind === kind ? "true" : undefined}
            className={`${tab} ${period.kind === kind ? "bg-brand text-white" : "text-muted hover:text-ink"}`}>{label}</Link>
        ))}
      </div>
      <div className="flex items-center justify-between gap-2">
        <Link className="btn-quiet" href={`${path}?${period.previous}`} scroll={false} aria-label="Vorige periode">←</Link>
        <span className="font-medium first-letter:uppercase">{period.label}</span>
        <Link className="btn-quiet" href={`${path}?${period.next}`} scroll={false} aria-label="Volgende periode">→</Link>
      </div>
    </div>
  );
}

const days = (n: number) => `${n} ${n === 1 ? "dag" : "dagen"}`;

export type HoursRow = { key: string; label: string; href: string; totals: Totals };

/** One bar per row on a shared scale. The number is always written out, so the bar only helps to compare. */
export function HoursList({ rows }: { rows: HoursRow[] }) {
  const max = Math.max(1, ...rows.map((r) => r.totals.workedMs));
  return (
    <ul className="divide-y divide-line">
      {rows.map(({ key, label, href, totals }) => (
        <li key={key}>
          <Link href={href} className="flex flex-col gap-1.5 py-3 hover:text-brand">
            <span className="flex justify-between gap-4">
              <span className="font-medium">{label}</span>
              <span className="font-semibold tabular-nums">{formatDuration(totals.workedMs)}</span>
            </span>
            <span aria-hidden className="block h-2">
              <span className="block h-full rounded-r bg-brand" style={{ width: `${(totals.workedMs / max) * 100}%` }} />
            </span>
            <span className="text-sm tabular-nums text-muted">
              {days(totals.days)} · {formatDuration(totals.breakMs)} pauze
              {totals.toCheck > 0 && <span className="text-warn"> · {totals.toCheck} na te kijken</span>}
            </span>
          </Link>
        </li>
      ))}
    </ul>
  );
}

export function TotalsRow({ totals }: { totals: Totals }) {
  const items = [
    ["Gewerkt", formatDuration(totals.workedMs)],
    ["Gewerkte dagen", String(totals.days)],
    ["Gemiddeld per dag", totals.days ? formatDuration(totals.workedMs / totals.days) : "–"],
    ["Pauze", formatDuration(totals.breakMs)],
  ];
  return (
    <dl className="grid grid-cols-2 gap-4 sm:grid-cols-4">
      {items.map(([label, value]) => (
        <div key={label}><dt className="text-sm text-muted">{label}</dt><dd className="text-xl font-semibold">{value}</dd></div>
      ))}
    </dl>
  );
}

/** Only worth showing when there is more than one store to compare. */
export function PerStore({ totals, stores }: { totals: Totals; stores: { id: string; name: string }[] }) {
  if (totals.perStore.size < 2) return null;
  const list = [...totals.perStore].sort((a, b) => b[1] - a[1]);
  return (
    <p className="text-sm tabular-nums text-muted">
      {list.map(([id, ms]) => `${stores.find((s) => s.id === id)?.name ?? "Onbekend"}: ${formatDuration(ms)}`).join(" · ")}
    </p>
  );
}
