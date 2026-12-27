import "server-only";
import { redirect } from "next/navigation";
import { errorCode } from "./labels";
import { userClient } from "./supabase/server";
import { serviceClient } from "./supabase/service";

type Tap = { p_tag_uid: string; p_counter: number; p_test_store?: string };

/** Opens the two-minute window for the signed-in employee and goes to the clock screen. */
export async function openTap(tap: Tap): Promise<never> {
  const { data: { user } } = await (await userClient()).auth.getUser();
  // Not signed in: leave the tag's counter alone.
  if (!user) redirect("/?tik=1");
  const { error } = await serviceClient().rpc("register_tap", { p_user: user.id, ...tap });
  if (error?.message === "not_an_employee") redirect("/?tik=1");
  redirect(error ? `/klok?fout=${errorCode(error.message)}` : "/klok");
}
