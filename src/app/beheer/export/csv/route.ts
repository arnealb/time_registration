import { redirect } from "next/navigation";
import type { NextRequest } from "next/server";
import { requireAdmin } from "@/lib/auth";
import { toCsv } from "@/lib/csv";
import { STATUS_LABEL, TYPE_LABEL } from "@/lib/labels";
import { loadPeriod } from "@/lib/queries";
import { deviations } from "@/lib/shifts";
import { fetchAll } from "@/lib/supabase/service";
import { isDate, timeOf, wallClock } from "@/lib/time";

const hours = (ms: number) => (ms / 3_600_000).toFixed(2).replace(".", ",");

export async function GET(request: NextRequest) {
  const { db } = await requireAdmin();
  const query = request.nextUrl.searchParams;
  const [from, to, employee] = [query.get("van"), query.get("tot"), query.get("medewerker") ?? ""];
  if (!isDate(from) || !isDate(to) || from > to || (employee && !/^[0-9a-f-]{36}$/.test(employee))) {
    redirect("/beheer/export?fout=invalid_input");
  }
  const [{ shifts, events }, employees, { data: stores }, roster] = await Promise.all([
    loadPeriod(db, from, to, employee || undefined),
    fetchAll((a, b) => db.from("employees").select("id, name").order("id").range(a, b)),
    db.from("stores").select("id, name"),
    fetchAll((a, b) => db.from("rosters").select("*").order("id").range(a, b)),
  ]);
  const person = new Map(employees.map((e) => [e.id, e.name]));
  const store = new Map(stores?.map((s) => [s.id, s.name]));

  const kind = query.get("soort") === "registraties" ? "registraties" : "uren";
  const rows = kind === "uren"
    ? [
        ["Medewerker", "Datum", "Start", "Einde", "Pauze (uur)", "Gewerkt (uur)", "Status", "Opmerkingen", "Afwijking van uurrooster"],
        ...shifts.map((s) => [
          person.get(s.employeeId) ?? "", s.day, timeOf(s.start), s.end ? timeOf(s.end) : "", hours(s.breakMs), hours(s.workedMs),
          STATUS_LABEL[s.status], s.issues.join(", "),
          deviations(roster.filter((r) => r.employee_id === s.employeeId), s.day, shifts.filter((o) => o.employeeId === s.employeeId && o.day === s.day)).join(", "),
        ]),
      ]
    : [
        ["Id", "Medewerker", "Winkel", "Type", "Tijdstip", "Geregistreerd op", "Bron", "Door", "Vervangt", "Telt mee", "Reden"],
        ...events.map((e) => [
          e.id, person.get(e.employee_id) ?? "", store.get(e.store_id) ?? "", TYPE_LABEL[e.type], wallClock(e.occurred_at), wallClock(e.recorded_at),
          e.source === "tag" ? "tag" : "beheer", person.get(e.created_by) ?? "", e.replaces_id ?? "", e.voided || e.superseded ? "nee" : "ja", e.reason ?? "",
        ]),
      ];
  return new Response(toCsv(rows), {
    headers: {
      "content-type": "text/csv; charset=utf-8",
      "content-disposition": `attachment; filename="${kind}_${from}_${to}.csv"`,
      "cache-control": "no-store",
    },
  });
}
