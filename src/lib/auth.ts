import "server-only";
import { redirect } from "next/navigation";
import { cache } from "react";
import { userClient } from "./supabase/server";

export const currentEmployee = cache(async () => {
  const db = await userClient();
  const { data: { user } } = await db.auth.getUser();
  if (!user) return null;
  const { data } = await db.from("employees").select("*").eq("user_id", user.id).eq("active", true).maybeSingle();
  return data ? { db, me: data } : null;
});

export async function requireEmployee() {
  return (await currentEmployee()) ?? redirect("/");
}

export async function requireAdmin() {
  const session = await requireEmployee();
  if (session.me.role !== "admin") redirect("/klok");
  return session;
}
