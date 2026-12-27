"use client";
import { useState, useTransition } from "react";
import { inviteLink } from "@/app/beheer/actions";
import { CopyLink } from "./copy-link";

export function InviteButton({ employeeId }: { employeeId: string }) {
  const [link, setLink] = useState<string | null>(null);
  const [failed, setFailed] = useState(false);
  const [pending, start] = useTransition();
  return (
    <div className="flex flex-col gap-3">
      <button className="btn self-start" disabled={pending} onClick={() => start(async () => {
        const result = await inviteLink(employeeId).catch(() => null);
        setLink(result);
        setFailed(!result);
      })}>Maak uitnodigingslink</button>
      {link && <CopyLink key={link} label="Stuur deze link door. Hij werkt één keer, binnen 7 dagen." link={link} share="Je bent uitgenodigd voor de tijdsregistratie. Kies hier je wachtwoord:" />}
      {failed && <p role="alert" className="text-sm text-bad">De link maken is niet gelukt.</p>}
    </div>
  );
}
