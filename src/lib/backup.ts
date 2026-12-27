import type { Json } from "./database.types";
import { fetchAll, type Db } from "./supabase/service";

/** Parents before children, so a restore can insert in this order. */
export const BACKUP_TABLES = ["companies", "stores", "tags", "employees", "rosters", "events"] as const;
type Row = Record<string, Json | undefined>;
export type Backup = { version: 1; created_at: string; tables: Record<(typeof BACKUP_TABLES)[number], Row[]> };

export async function createBackup(db: Db): Promise<Backup> {
  const tables = {} as Backup["tables"];
  // Children first: a row added halfway can then never point to a parent we missed.
  for (const table of [...BACKUP_TABLES].reverse()) {
    const order = table === "events" ? "recorded_at" : "id";
    tables[table] = await fetchAll<Row>((from, to) =>
      db.from(table).select("*").order(order).order("id").range(from, to) as never);
  }
  return { version: 1, created_at: new Date().toISOString(), tables };
}

/** Fills an empty database. Logins are not in the backup: send new invites afterwards. */
export async function restoreBackup(db: Db, backup: Backup) {
  if (backup.version !== 1) throw new Error("Unknown backup version");
  const { count, error } = await db.from("companies").select("*", { count: "exact", head: true });
  if (error) throw new Error(error.message);
  if (count) throw new Error("The database is not empty; restore into a new project");
  for (const table of BACKUP_TABLES) {
    const rows = backup.tables[table].map((row) => (table === "employees" ? { ...row, user_id: null } : row));
    for (let i = 0; i < rows.length; i += 500) {
      const { error: insertError } = await db.from(table).insert(rows.slice(i, i + 500) as never);
      if (insertError) throw new Error(`${table}: ${insertError.message}`);
    }
  }
  // These rows were already offered to the Google Sheet before the backup.
  const { error: outboxError } = await db.from("sheet_outbox")
    .update({ synced_at: new Date().toISOString() }).is("synced_at", null);
  if (outboxError) throw new Error(outboxError.message);
}
