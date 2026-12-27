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
    .select("employee_id, employees!inner(id, name, email, user_id, active)")
    .eq("token_hash", hashToken(token)).is("used_at", null).gt("expires_at", new Date().toISOString())
    .eq("employees.active", true).maybeSingle();
  return data?.employees ?? null;
}

/** Uses up the invite and sets the login. Also the way to get a new password. Returns an error code or null. */
export async function redeemInvite(db: Db, token: string, email: string, password: string): Promise<string | null> {
  const employee = await findInvite(db, token);
  if (!employee) return "invite_expired";
  const token_hash = hashToken(token);
  const { data: claimed } = await db.from("invites").update({ used_at: new Date().toISOString() })
    .eq("token_hash", token_hash).is("used_at", null).select("employee_id");
  if (!claimed?.length) return "invite_expired";

  const login = { email, password, email_confirm: true };
  const { data, error } = employee.user_id
    ? await db.auth.admin.updateUserById(employee.user_id, login)
    : await db.auth.admin.createUser(login);
  if (error) {
    await db.from("invites").update({ used_at: null }).eq("token_hash", token_hash);
    return error.code === "email_exists" ? "email_exists" : error.code === "weak_password" ? "weak_password" : "unknown";
  }
  const { error: linkError } = await db.from("employees").update({ user_id: data.user.id, email }).eq("id", employee.id);
  if (linkError) throw new Error(linkError.message);
  return null;
}
