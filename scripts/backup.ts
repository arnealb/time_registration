// npm run backup            writes backups/<time>.json
// npm run restore -- <file>  fills an empty database from such a file
import { mkdirSync, readFileSync, writeFileSync } from "node:fs";
import { createBackup, restoreBackup } from "../src/lib/backup";
import { serviceClient } from "../src/lib/supabase/service";

const [command, file] = process.argv.slice(2);
if (command === "restore" && file) {
  await restoreBackup(serviceClient(), JSON.parse(readFileSync(file, "utf8")));
  console.log("Restored. Everyone needs a new invite link: npm run invite -- \"Name\" for the first admin.");
} else {
  const backup = await createBackup(serviceClient());
  mkdirSync("backups", { recursive: true });
  const path = `backups/${backup.created_at.replaceAll(":", "-")}.json`;
  writeFileSync(path, JSON.stringify(backup), { mode: 0o600 });
  console.log(`${path}: ${backup.tables.events.length} events`);
}
