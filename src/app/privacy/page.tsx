import type { Metadata } from "next";

export const metadata: Metadata = { title: "Wat wordt er geregistreerd?" };

export default function Privacy() {
  return (
    <main className="mx-auto flex max-w-xl flex-col gap-4 px-6 py-10 leading-relaxed">
      <h1>Wat wordt er geregistreerd?</h1>
      <p>Deze app houdt bij wanneer je begint, pauzeert en stopt met werken. Dat dient om je arbeidstijd correct vast te leggen en je loon te berekenen.</p>
      <h2>Dit bewaren we</h2>
      <ul className="list-disc pl-5">
        <li>je naam en, als je dat opgeeft, je e-mailadres voor herinneringen;</li>
        <li>het tijdstip van elke start, pauze en stop, en in welke winkel;</li>
        <li>je uurrooster;</li>
        <li>correcties, met de reden en wie ze maakte.</li>
      </ul>
      <h2>Dit bewaren we niet</h2>
      <p>Geen locatie (gps), geen vingerafdruk of gezichtsherkenning, en geen andere gegevens van je telefoon.</p>
      <h2>Wie kan het zien</h2>
      <p>Jij ziet je eigen uren. Je beheerder ziet de uren van alle medewerkers. De arbeidsinspectie kan de registraties opvragen.</p>
      <h2>Hoe lang</h2>
      <p>We bewaren registraties vijf jaar. Een registratie wordt nooit overschreven: een correctie komt er als nieuwe regel bij.</p>
      <p>Vragen, of wil je je gegevens inkijken of laten verbeteren? Spreek je beheerder aan.</p>
    </main>
  );
}
