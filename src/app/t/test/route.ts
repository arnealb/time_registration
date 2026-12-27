import { notFound, redirect } from "next/navigation";
import type { NextRequest } from "next/server";
import { openTap } from "@/lib/tap";

/** Plain test link without a tag: /t/test?winkel=<store id>. Off unless ENABLE_TEST_TAP is "true". */
export async function GET(request: NextRequest) {
  if (process.env.ENABLE_TEST_TAP !== "true") notFound();
  const store = request.nextUrl.searchParams.get("winkel") ?? "";
  if (!/^[0-9a-f-]{36}$/i.test(store)) redirect("/klok?fout=unknown_tag");
  return openTap({ p_tag_uid: "", p_counter: 0, p_test_store: store });
}
