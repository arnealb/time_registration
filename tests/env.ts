// Points the tests at the local Supabase, never at the project in .env.local.
import { execFileSync } from "node:child_process";

const out = execFileSync("npx", ["supabase", "status", "-o", "env"], { encoding: "utf8", stdio: ["ignore", "pipe", "ignore"] });
const value = (key: string) => out.match(new RegExp(`^${key}="?([^"\\n]+)"?$`, "m"))?.[1];
const url = value("API_URL");
if (!url || !["127.0.0.1", "localhost"].includes(new URL(url).hostname)) throw new Error("Start the local database first: npm run db:start");
process.env.NEXT_PUBLIC_SUPABASE_URL = url;
process.env.NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY = value("PUBLISHABLE_KEY") ?? value("ANON_KEY");
process.env.SUPABASE_SECRET_KEY = value("SECRET_KEY") ?? value("SERVICE_ROLE_KEY");
