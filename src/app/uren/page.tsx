import type { Metadata } from "next";
import { Shell, WeekNav } from "@/components/ui";
import { Week } from "@/components/week";
import { requireEmployee } from "@/lib/auth";
import { loadPeriod } from "@/lib/queries";
import { addDays, isDate, mondayOf, today } from "@/lib/time";

export const metadata: Metadata = { title: "Mijn uren" };

export default async function MyHours({ searchParams }: PageProps<"/uren">) {
  const { db, me } = await requireEmployee();
  const { week } = await searchParams;
  const monday = mondayOf(isDate(week) ? week : today());
  const [{ shifts }, { data: roster }] = await Promise.all([
    loadPeriod(db, monday, addDays(monday, 6), me.id),
    db.from("rosters").select("*").eq("employee_id", me.id),
  ]);
  return (
    <Shell name={me.name} admin={me.role === "admin"}>
      <h1>Mijn uren</h1>
      <WeekNav monday={monday} path="/uren" />
      <Week monday={monday} shifts={shifts} roster={roster ?? []} />
      <p className="text-sm text-muted">Klopt er iets niet? Vraag je beheerder om een correctie. De oorspronkelijke registratie blijft altijd bewaard.</p>
    </Shell>
  );
}
