import type { Metadata } from "next";
import Link from "next/link";
import { Submit } from "@/components/submit";
import { Notice, Shell } from "@/components/ui";
import { requireAdmin } from "@/lib/auth";
import { addEmployee } from "../actions";

export const metadata: Metadata = { title: "Medewerkers" };

export default async function Employees({ searchParams }: PageProps<"/beheer/medewerkers">) {
  const { db, me } = await requireAdmin();
  const { fout } = await searchParams;
  const { data: employees } = await db.from("employees").select("*").order("active", { ascending: false }).order("name");
  return (
    <Shell name={me.name} admin wide>
      <h1>Medewerkers</h1>
      <Notice error={fout as string} />
      <ul className="panel divide-y divide-line py-0">
        {employees?.map((e) => (
          <li key={e.id}>
            <Link href={`/beheer/medewerkers/${e.id}`} className="flex min-h-14 items-center justify-between gap-4 hover:text-brand">
              <span className="font-medium">{e.name}{e.role === "admin" && <span className="font-normal text-muted"> · beheerder</span>}</span>
              <span className="text-sm text-muted">{!e.active ? "Niet actief" : e.user_id ? "Toestel gekoppeld" : "Nog niet gekoppeld"}</span>
            </Link>
          </li>
        ))}
      </ul>
      <form action={addEmployee} className="panel flex flex-col gap-4 sm:max-w-md">
        <h2>Medewerker toevoegen</h2>
        <label className="field">Naam<input name="name" required maxLength={100} autoComplete="off" /></label>
        <label className="field">E-mail voor herinneringen (niet verplicht)<input name="email" type="email" autoComplete="off" /></label>
        <label className="flex min-h-11 items-center gap-2"><input type="checkbox" name="admin" className="size-5" />Is beheerder</label>
        <Submit>Toevoegen</Submit>
      </form>
    </Shell>
  );
}
