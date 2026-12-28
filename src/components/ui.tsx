import Link from "next/link";
import { signOut } from "@/app/actions";
import { isPlatformAdmin } from "@/lib/auth";
import { errorText } from "@/lib/labels";
import { addDays, formatDate } from "@/lib/time";

export async function Shell({ name, admin, children }: { name: string; admin: boolean; children: React.ReactNode }) {
  // Employees have a single screen, so they get no menu.
  const links = admin ? [["/beheer", "Overzicht"], ["/beheer/medewerkers", "Medewerkers"], ["/klok", "Klok"], ["/beheer/winkels", "Instellingen"]] : [];
  if (admin && await isPlatformAdmin()) links.push(["/platform", "Platform"]);
  return (
    <div className={`mx-auto flex min-h-dvh flex-col gap-6 px-4 py-4 ${admin ? "max-w-xl" : "max-w-md"}`}>
      <header className="flex flex-wrap items-center justify-between gap-x-6 gap-y-1 border-b border-line pb-2">
        <nav className="flex flex-wrap gap-x-4">
          {!admin && <Link href="/klok" className="flex min-h-11 items-center font-medium">{name}</Link>}
          {links.map(([href, label]) => (
            <Link key={href} href={href!} className="flex min-h-11 items-center font-medium text-brand hover:underline">{label}</Link>
          ))}
        </nav>
        <form action={signOut} className="flex items-center gap-3 text-sm text-muted">
          {admin && <span className="max-sm:hidden">{name}</span>}<button className="min-h-11 cursor-pointer text-brand hover:underline">Afmelden</button>
        </form>
      </header>
      <main className="flex flex-col gap-6 pb-10">{children}</main>
    </div>
  );
}

export function Notice({ error, ok }: { error?: string; ok?: string | null }) {
  const text = errorText(error);
  if (text) return <p role="alert" className="note bg-bad-bg text-bad">{text}</p>;
  return ok ? <p role="status" className="note bg-brand text-white">{ok}</p> : null;
}

export function WeekNav({ monday, path }: { monday: string; path: string }) {
  const short = { day: "numeric", month: "short" } as const;
  return (
    <div className="flex items-center justify-between gap-2">
      <Link className="btn-quiet" href={`${path}?week=${addDays(monday, -7)}`} aria-label="Vorige week">←</Link>
      <span className="font-medium">{formatDate(monday, short)} – {formatDate(addDays(monday, 6), { ...short, year: "numeric" })}</span>
      <Link className="btn-quiet" href={`${path}?week=${addDays(monday, 7)}`} aria-label="Volgende week">→</Link>
    </div>
  );
}

/** A section that stays folded until someone needs it. */
export function Fold({ title, open, children }: { title: string; open?: boolean; children: React.ReactNode }) {
  return (
    <details className="panel" open={open}>
      <summary className="min-h-6">{title}</summary>
      <div className="flex flex-col gap-4 pt-4">{children}</div>
    </details>
  );
}
