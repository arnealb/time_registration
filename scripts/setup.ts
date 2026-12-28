// Creates a company with its first store and admin, and prints the admin's invite link.
import { createInvite } from "../src/lib/invites";
import { serviceClient } from "../src/lib/supabase/service";

const [company, store, admin] = process.argv.slice(2);
if (!company || !store || !admin) {
  console.error('Usage: npm run setup -- "Company" "Store" "Admin name"');
  process.exit(1);
}
const db = serviceClient();
const { data: id, error } = await db.rpc("create_company", { p_name: company, p_store: store, p_boss: admin });
if (error) throw new Error(error.message);
console.log(`Invite link for ${admin} (works once, 7 days):\n${await createInvite(db, id)}`);
