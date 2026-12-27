import { createHash, randomBytes } from "node:crypto";
import type { Db } from "./supabase/service";

const VALID_DAYS = 7;
export const hashToken = (token: string) => createHash("sha256").update(token).digest("hex");

export function appUrl() {
  if (process.env.APP_URL) return process.env.APP_URL.replace(/\/$/, "");
  const host = process.env.VERCEL_PROJECT_PRODUCTION_URL;
  return host ? `https://${host}` : "http://localhost:3000";
}

/** Only the hash is stored, so the database never contains a usable link. */
export async function createInvite(db: Db, employeeId: string) {
  const token = randomBytes(24).toString("base64url");
  const { error } = await db.from("invites").insert({
    token_hash: hashToken(token),
    employee_id: employeeId,
    expires_at: new Date(Date.now() + VALID_DAYS * 86_400_000).toISOString(),
  });
  if (error) throw new Error(error.message);
  return `${appUrl()}/uitnodiging/${token}`;
}

export async function findInvite(db: Db, token: string) {
  const { data } = await db.from("invites")
    .select("employee_id, employees!inner(id, name, user_id, active)")
    .eq("token_hash", hashToken(token)).is("used_at", null).gt("expires_at", new Date().toISOString())
    .eq("employees.active", true).maybeSingle();
  return data?.employees ?? null;
}

/** Uses up the invite and returns a one-time code that signs this device in. */
export async function redeemInvite(db: Db, token: string): Promise<string | null> {
  const employee = await findInvite(db, token);
  if (!employee) return null;
  const { data: claimed } = await db.from("invites").update({ used_at: new Date().toISOString() })
    .eq("token_hash", hashToken(token)).is("used_at", null).select("employee_id");
  if (!claimed?.length) return null;

  // People sign in with links only; the address is a placeholder that receives no mail.
  const email = `${employee.id}@login.invalid`;
  if (!employee.user_id) {
    const { data, error } = await db.auth.admin.createUser({ email, email_confirm: true });
    if (error) throw error;
    const { error: linkError } = await db.from("employees").update({ user_id: data.user.id }).eq("id", employee.id);
    if (linkError) throw new Error(linkError.message);
  }
  const { data, error } = await db.auth.admin.generateLink({ type: "magiclink", email });
  if (error) throw error;
  return data.properties.hashed_token;
}
