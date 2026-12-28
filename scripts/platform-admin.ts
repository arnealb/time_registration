// Gives an existing account access to /platform: npm run platform-admin -- <e-mail>
import { serviceClient } from "../src/lib/supabase/service";

const db = serviceClient();
const email = (process.argv[2] ?? "").toLowerCase();
const { data, error } = await db.from("employees").select("user_id, name").eq("email", email).not("user_id", "is", null);
if (error) throw new Error(error.message);
if (data.length !== 1) throw new Error(`${data.length} accounts have that e-mail address`);
const { error: insertError } = await db.from("platform_admins").upsert({ user_id: data[0]!.user_id! });
if (insertError) throw new Error(insertError.message);
console.log(`${data[0]!.name} can open /platform`);
