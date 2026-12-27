// New invite for an admin who lost every device: npm run invite -- "Name"
import { createInvite } from "../src/lib/invites";
import { serviceClient } from "../src/lib/supabase/service";

const db = serviceClient();
const { data, error } = await db.from("employees").select("id, name, companies(name)").eq("active", true).ilike("name", process.argv[2] ?? "");
if (error) throw new Error(error.message);
if (data.length !== 1) throw new Error(`${data.length} active employees have that name`);
console.log(`${data[0]!.name}, ${data[0]!.companies?.name}:\n${await createInvite(db, data[0]!.id)}`);
