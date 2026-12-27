"use client";
import { useState } from "react";

export function CopyLink({ label, link, share }: { label: string; link: string; share?: string }) {
  const [message, setMessage] = useState("");
  const copy = () => navigator.clipboard.writeText(link)
    .then(() => setMessage("Gekopieerd."), () => setMessage("Kopiëren lukte niet. Selecteer de link zelf."));
  return (
    <div className="flex flex-col gap-2">
      <label className="field">{label}<input readOnly value={link} onFocus={(e) => e.target.select()} /></label>
      <div className="flex flex-wrap gap-2">
        <button type="button" className="btn-quiet" onClick={copy}>Kopieer link</button>
        {share && (
          <>
            <a className="btn-quiet" href={`https://wa.me/?text=${encodeURIComponent(`${share} ${link}`)}`} target="_blank" rel="noreferrer">WhatsApp</a>
            <a className="btn-quiet" href={`mailto:?subject=${encodeURIComponent("Uitnodiging tijdsregistratie")}&body=${encodeURIComponent(`${share}\n\n${link}`)}`}>E-mail</a>
          </>
        )}
      </div>
      <p role="status" className="text-sm">{message}</p>
    </div>
  );
}
