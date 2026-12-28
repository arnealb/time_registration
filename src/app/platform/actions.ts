"use server";
import { revalidatePath } from "next/cache";
import { redirect } from "next/navigation";
import { requirePlatformAdmin } from "@/lib/auth";
import { createInvite } from "@/lib/invites";
import { serviceClient } from "@/lib/supabase/service";

const text = (form: FormData, key: string) => String(form.get(key) ?? "").trim();

export async function addCompany(form: FormData) {
  await requirePlatformAdmin();
  const [name, store, boss] = [text(form, "name"), text(form, "store"), text(form, "boss")];
  if (!name || !store || !boss) redirect("/platform?fout=invalid_input");
  const { data, error } = await serviceClient().rpc("create_company", { p_name: name, p_store: store, p_boss: boss });
  revalidatePath("/platform");
  redirect(error ? "/platform?fout=unknown" : `/platform?nieuw=${data}`);
}

/** Only for bosses: they invite their own staff. */
export async function bossInviteLink(employeeId: string): Promise<string | null> {
  await requirePlatformAdmin();
  const db = serviceClient();
  const { data } = await db.from("employees").select("id").eq("id", employeeId).eq("role", "admin").eq("active", true).maybeSingle();
  return data ? createInvite(db, data.id) : null;
}

export async function setCompanyActive(id: string, active: boolean) {
  await requirePlatformAdmin();
  const { error } = await serviceClient().from("companies").update({ active }).eq("id", id);
  revalidatePath("/", "layout");
  redirect(error ? "/platform?fout=unknown" : `/platform?ok=${active ? "Bedrijf is weer actief." : "Bedrijf is stopgezet."}`);
}
