import type { Metadata } from "next";
import Link from "next/link";
import { redirect } from "next/navigation";
import { Submit } from "@/components/submit";
import { findInvite, redeemInvite } from "@/lib/invites";
import { userClient } from "@/lib/supabase/server";
import { serviceClient } from "@/lib/supabase/service";

export const metadata: Metadata = { title: "Uitnodiging", referrer: "no-referrer" };

async function accept(token: string) {
  "use server";
  const code = await redeemInvite(serviceClient(), token);
  if (!code) redirect(`/uitnodiging/${encodeURIComponent(token)}`);
  const { error } = await (await userClient()).auth.verifyOtp({ token_hash: code, type: "email" });
  if (error) throw error;
  redirect("/");
}

// Opening the page does not use up the link: chat apps open links to make a preview.
export default async function Invite({ params }: PageProps<"/uitnodiging/[token]">) {
  const { token } = await params;
  const employee = await findInvite(serviceClient(), token);
  return (
    <main className="mx-auto flex min-h-dvh max-w-md flex-col justify-center gap-4 px-6">
      {employee ? (
        <>
          <h1>Welkom, {employee.name}</h1>
          <p>Koppel dit toestel aan je naam. Dat hoef je maar één keer te doen.</p>
          <p className="text-muted">Doe dit in de browser die je telefoon standaard gebruikt, want daar opent ook de tag in de winkel. Koppel alleen je eigen telefoon.</p>
          <form action={accept.bind(null, token)}><Submit className="btn-big">Dit toestel koppelen</Submit></form>
          <Link href="/privacy" className="text-brand underline">Wat wordt er geregistreerd?</Link>
        </>
      ) : (
        <>
          <h1>Deze link werkt niet meer</h1>
          <p>Een uitnodiging werkt één keer en is 7 dagen geldig. Vraag je beheerder om een nieuwe.</p>
          <Link href="/" className="text-brand underline">Naar de app</Link>
        </>
      )}
    </main>
  );
}
