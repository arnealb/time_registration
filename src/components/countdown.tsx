"use client";
import { useRouter } from "next/navigation";
import { useEffect, useState } from "react";

/** Shows the time left and reloads the page's data when it runs out. */
export function Countdown({ seconds }: { seconds: number }) {
  const router = useRouter();
  const [left, setLeft] = useState(seconds);
  useEffect(() => {
    const end = Date.now() + seconds * 1000;
    const timer = setInterval(() => {
      const next = Math.max(0, Math.ceil((end - Date.now()) / 1000));
      setLeft(next);
      if (next === 0) {
        clearInterval(timer);
        router.refresh();
      }
    }, 500);
    return () => clearInterval(timer);
  }, [seconds, router]);
  return <span className="tabular-nums">Nog {left} seconden om te kiezen</span>;
}
