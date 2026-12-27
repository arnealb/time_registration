import type { Metadata } from "next";
import { Notice, Shell } from "@/components/ui";
import { requireAdmin } from "@/lib/auth";
import { today } from "@/lib/time";

export const metadata: Metadata = { title: "Export" };

export default async function Export({ searchParams }: PageProps<"/beheer/export">) {
  const { db, me } = await requireAdmin();
  const { fout } = await searchParams;
  const { data: employees } = await db.from("employees").select("id, name").order("name");
  return (
    <Shell name={me.name} admin>
      <h1>Uren downloaden</h1>
      <Notice error={fout as string} />
      <form action="/beheer/export/csv" className="panel flex flex-col gap-4">
        <label className="field">Medewerker<select name="medewerker"><option value="">Iedereen</option>{employees?.map((e) => <option key={e.id} value={e.id}>{e.name}</option>)}</select></label>
        <label className="field">Van<input type="date" name="van" required defaultValue={`${today().slice(0, 7)}-01`} /></label>
        <label className="field">Tot en met<input type="date" name="tot" required defaultValue={today()} /></label>
        <button className="btn" name="soort" value="uren">Download uren</button>
        <button className="btn-quiet" name="soort" value="registraties">Download volledige geschiedenis</button>
        <p className="text-sm text-muted">De geschiedenis bevat ook correcties, met de reden. Gebruik die bij een controle.</p>
      </form>
    </Shell>
  );
}
