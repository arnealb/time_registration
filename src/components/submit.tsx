"use client";
import { useFormStatus } from "react-dom";

export function Submit({ className = "btn", ...props }: React.ComponentProps<"button">) {
  const { pending } = useFormStatus();
  return <button type="submit" className={className} {...props} disabled={pending} />;
}
