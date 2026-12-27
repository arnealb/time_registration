import { redirect } from "next/navigation";
import type { NextRequest } from "next/server";
import { keysFromEnv, verifyTagLink } from "@/lib/sdm";
import { openTap } from "@/lib/tap";

/** The address on the NFC tag: /t?e=<encrypted uid and counter>&c=<signature> */
export async function GET(request: NextRequest) {
  // A browser that loads links ahead of time must not use up the tap.
  if (request.headers.get("sec-purpose")?.includes("prefetch")) return new Response(null, { status: 503 });
  const keys = keysFromEnv();
  if (!keys) redirect("/klok?fout=not_configured");
  const query = request.nextUrl.searchParams;
  const tag = verifyTagLink(query.get("e") ?? "", query.get("c") ?? "", keys);
  if (!tag) redirect("/klok?fout=invalid_tag");
  return openTap({ p_tag_uid: tag.uid, p_counter: tag.counter });
}

export const HEAD = () => new Response(null);
