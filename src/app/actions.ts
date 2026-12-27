"use server";
import { redirect } from "next/navigation";
import { redeemInvite } from "@/lib/invites";
import { userClient } from "@/lib/supabase/server";
import { serviceClient } from "@/lib/supabase/service";

const credentials = (form: FormData) => ({
  email: String(form.get("email") ?? "").trim().toLowerCase(), password: String(form.get("password") ?? ""),
});

export async function signIn(form: FormData) {
  const { error } = await (await userClient()).auth.signInWithPassword(credentials(form));
  redirect(error ? "/?fout=wrong_login" : "/");
}

/** Only this device. "Telefoon kwijt" on the employee page signs out all of them. */
export async function signOut() {
  await (await userClient()).auth.signOut({ scope: "local" });
  redirect("/");
}

export async function acceptInvite(token: string, form: FormData) {
  const { email, password } = credentials(form);
  const path = `/uitnodiging/${encodeURIComponent(token)}`;
  if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email)) redirect(`${path}?fout=invalid_input`);
  if (password.length < 8) redirect(`${path}?fout=weak_password`);
  const problem = await redeemInvite(serviceClient(), token, email, password);
  if (problem) redirect(`${path}?fout=${problem}`);
  const { error } = await (await userClient()).auth.signInWithPassword({ email, password });
  redirect(error ? "/?fout=wrong_login" : "/");
}
