"use client";
import { useState, useTransition } from "react";
import { inviteLink } from "@/app/beheer/actions";

export function InviteButton({ employeeId }: { employeeId: string }) {
  const [link, setLink] = useState<string | null>(null);
  const [message, setMessage] = useState("");
  const [pending, start] = useTransition();
  return (
    <div className="flex flex-col gap-3">
      <button className="btn self-start" disabled={pending} onClick={() => start(async () => {
        const result = await inviteLink(employeeId).catch(() => null);
        setLink(result);
        setMessage(result ? "" : "De link maken is niet gelukt.");
      })}>Maak uitnodigingslink</button>
      {link && (
        <>
          <label className="field">Stuur deze link door. Hij werkt één keer, binnen 7 dagen.
            <input readOnly value={link} onFocus={(e) => e.target.select()} />
          </label>
          <button className="btn-quiet self-start" onClick={() =>
            navigator.clipboard.writeText(link).then(() => setMessage("Gekopieerd."), () => setMessage("Kopiëren lukte niet. Selecteer de link zelf."))
          }>Kopieer link</button>
        </>
      )}
      <p role="status" className="text-sm text-muted">{message}</p>
    </div>
  );
}
