import "server-only";
import { notFound, redirect } from "next/navigation";
import { cache } from "react";
import { userClient } from "./supabase/server";
import { serviceClient } from "./supabase/service";

export const currentUser = cache(async () => {
  const db = await userClient();
  const { data: { user } } = await db.auth.getUser();
  return { db, user };
});

/** The owner of the platform, not the boss of a company. */
export const isPlatformAdmin = cache(async () => {
  const { user } = await currentUser();
  if (!user) return false;
  const { data } = await serviceClient().from("platform_admins").select("user_id").eq("user_id", user.id).maybeSingle();
  return Boolean(data);
});

export async function requirePlatformAdmin() {
  const { user } = await currentUser();
  if (!user) redirect("/");
  if (!(await isPlatformAdmin())) notFound();
}

export const currentEmployee = cache(async () => {
  const { db, user } = await currentUser();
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
