import { redirect } from "next/navigation";
import { Submit } from "@/components/submit";
import { Notice } from "@/components/ui";
import { currentEmployee, currentUser, isPlatformAdmin } from "@/lib/auth";
import { signIn } from "./actions";

export default async function Home({ searchParams }: PageProps<"/">) {
  const session = await currentEmployee();
  if (session) redirect(session.me.role === "admin" ? "/beheer" : "/klok");
  if (await isPlatformAdmin()) redirect("/platform");
  const { user } = await currentUser();
  const { tik, fout } = await searchParams;
  return (
    <main className="mx-auto flex min-h-dvh max-w-md flex-col justify-center gap-4 px-6">
      <h1>Tijdsregistratie</h1>
      {user && <p className="note bg-warn-bg text-warn">Je account is niet actief. Neem contact op met je beheerder.</p>}
      {tik && !user && <p className="note bg-warn-bg text-warn">Je tik is niet geregistreerd, want je bent niet aangemeld. Meld je aan en tik daarna opnieuw.</p>}
      <Notice error={fout as string} />
      <form action={signIn} className="flex flex-col gap-4">
        <label className="field">E-mailadres<input name="email" type="email" required autoComplete="username" /></label>
        <label className="field">Wachtwoord<input name="password" type="password" required autoComplete="current-password" /></label>
        <Submit>Aanmelden</Submit>
      </form>
      <p className="text-sm text-muted">Nog geen account, of je wachtwoord vergeten? Vraag je beheerder om een uitnodigingslink.</p>
    </main>
  );
}
