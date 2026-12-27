import type { Metadata } from "next";
import Link from "next/link";
import { acceptInvite } from "@/app/actions";
import { Submit } from "@/components/submit";
import { Notice } from "@/components/ui";
import { findInvite } from "@/lib/invites";
import { serviceClient } from "@/lib/supabase/service";

export const metadata: Metadata = { title: "Uitnodiging", referrer: "no-referrer" };

// Opening the page does not use up the link: chat apps open links to make a preview.
export default async function Invite({ params, searchParams }: PageProps<"/uitnodiging/[token]">) {
  const { token } = await params;
  const { fout } = await searchParams;
  const employee = await findInvite(serviceClient(), token);
  return (
    <main className="mx-auto flex min-h-dvh max-w-md flex-col justify-center gap-4 px-6">
      {employee ? (
        <>
          <h1>Welkom, {employee.name}</h1>
          <p>Kies waarmee je je aanmeldt. Je blijft daarna aangemeld op dit toestel.</p>
          <Notice error={fout as string} />
          <form action={acceptInvite.bind(null, token)} className="flex flex-col gap-4">
            <label className="field">E-mailadres<input name="email" type="email" required autoComplete="username" defaultValue={employee.email ?? ""} /></label>
            <label className="field">Wachtwoord (minstens 8 tekens)<input name="password" type="password" required minLength={8} autoComplete="new-password" /></label>
            <Submit>Bewaren en aanmelden</Submit>
          </form>
          <p className="text-sm text-muted">Doe dit in de browser die je telefoon standaard gebruikt, want daar opent ook de tag in de winkel.</p>
          <Link href="/privacy" className="text-brand underline">Wat wordt er geregistreerd?</Link>
        </>
      ) : (
        <>
          <h1>Deze link werkt niet meer</h1>
          <p>Een uitnodiging werkt één keer en is 7 dagen geldig. Vraag je beheerder om een nieuwe.</p>
          <Link href="/" className="text-brand underline">Naar aanmelden</Link>
        </>
      )}
    </main>
  );
}
