// Creates a company with its first store and admin, and prints the admin's invite link.
import { createInvite } from "../src/lib/invites";
import { serviceClient } from "../src/lib/supabase/service";

const [company, store, admin] = process.argv.slice(2);
if (!company || !store || !admin) {
  console.error('Usage: npm run setup -- "Company" "Store" "Admin name"');
  process.exit(1);
}
const db = serviceClient();
const must = <T>({ data, error }: { data: T; error: { message: string } | null }): NonNullable<T> => {
  if (error || !data) throw new Error(error?.message ?? "No data");
  return data;
};
const { id: company_id } = must(await db.from("companies").insert({ name: company }).select("id").single());
must(await db.from("stores").insert({ company_id, name: store }).select("id").single());
const { id } = must(await db.from("employees").insert({ company_id, name: admin, role: "admin" }).select("id").single());
console.log(`Invite link for ${admin} (works once, 7 days):\n${await createInvite(db, id)}`);
