import { cookies } from "next/headers";
import { redirect } from "next/navigation";
import type { NextRequest } from "next/server";
import { after } from "next/server";
import { requireAdmin } from "@/lib/auth";
import { setUpDrive } from "@/lib/google";
import { syncSheet } from "@/lib/sheet-sync";
import { serviceClient } from "@/lib/supabase/service";

export const maxDuration = 60;

export async function GET(request: NextRequest) {
  const { db, me } = await requireAdmin();
  const query = request.nextUrl.searchParams;
  const store = await cookies();
  const state = store.get("google_state")?.value;
  store.delete({ name: "google_state", path: "/beheer/google" });
  const code = query.get("code");
  if (!code || !state || state !== query.get("state")) redirect("/beheer/winkels?fout=google_failed");

  let connected = false;
  try {
    const { data: company } = await db.from("companies").select("name").eq("id", me.company_id).single();
    const connection = await setUpDrive(code, company?.name ?? "");
    const service = serviceClient();
    // The sheet is new, so it gets the full history.
    const queued = await service.from("sheet_outbox").update({ synced_at: null, claimed_at: null }).eq("company_id", me.company_id);
    if (queued.error) throw new Error(queued.error.message);
    const saved = await service.from("google_connections")
      .upsert({ company_id: me.company_id, last_error: null, last_backup_at: null, ...connection });
    if (saved.error) throw new Error(saved.error.message);
    connected = true;
  } catch (cause) {
    console.error("Google connection failed:", cause);
  }
  if (!connected) redirect("/beheer/winkels?fout=google_failed");
  after(() => syncSheet(serviceClient(), me.company_id).catch((cause) => console.error("sheet sync failed:", cause)));
  redirect(`/beheer/winkels?ok=${encodeURIComponent("Google Drive is verbonden.")}`);
}
