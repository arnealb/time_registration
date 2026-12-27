import { redirect } from "next/navigation";
import { currentEmployee } from "@/lib/auth";

export default async function Home({ searchParams }: PageProps<"/">) {
  const session = await currentEmployee();
  if (session) redirect(session.me.role === "admin" ? "/beheer" : "/klok");
  const { tik } = await searchParams;
  return (
    <main className="mx-auto flex min-h-dvh max-w-md flex-col justify-center gap-4 px-6">
      <h1>Tijdsregistratie</h1>
      {tik && <p className="note bg-warn-bg text-warn">Je tik is niet geregistreerd, want deze telefoon is nog niet gekoppeld.</p>}
      <p>Open op deze telefoon de uitnodigingslink die je van je beheerder kreeg. Daarna blijf je aangemeld.</p>
      <p className="text-muted">Geen link, of werkt hij niet meer? Vraag je beheerder om een nieuwe.</p>
    </main>
  );
}
