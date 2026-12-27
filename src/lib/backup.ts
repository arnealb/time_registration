import type { Json } from "./database.types";
import { fetchAll, type Db } from "./supabase/service";

/** Parents before children, so a restore can insert in this order. */
export const BACKUP_TABLES = ["companies", "stores", "tags", "employees", "rosters", "events"] as const;
type Row = Record<string, Json | undefined>;
export type Backup = { version: 1; created_at: string; tables: Record<(typeof BACKUP_TABLES)[number], Row[]> };

/** One company, or everything when no company is given. */
export async function createBackup(db: Db, companyId?: string): Promise<Backup> {
  const tables = {} as Backup["tables"];
  // Children first: a row added halfway can then never point to a parent we missed.
  for (const table of [...BACKUP_TABLES].reverse()) {
    const [columns, owner] = {
      companies: ["*", "id"], stores: ["*", "company_id"], employees: ["*", "company_id"], events: ["*", "company_id"],
      tags: ["*, stores!inner()", "stores.company_id"], rosters: ["*, employees!inner()", "employees.company_id"],
    }[table] as [string, string];
    tables[table] = await fetchAll<Row>((from, to) => {
      let query = db.from(table).select(columns);
      if (companyId) query = query.eq(owner as never, companyId as never);
      return query.order((table === "events" ? "recorded_at" : "id") as never).order("id").range(from, to) as never;
    });
  }
  return { version: 1, created_at: new Date().toISOString(), tables };
}

/** Puts back companies that are not in the database. Logins are not in the backup: send new invites afterwards. */
export async function restoreBackup(db: Db, backup: Backup) {
  if (backup.version !== 1) throw new Error("Unknown backup version");
  const ids = backup.tables.companies.map((c) => String(c.id));
  const { count, error } = await db.from("companies").select("*", { count: "exact", head: true }).in("id", ids);
  if (error) throw new Error(error.message);
  if (count) throw new Error("This company is already in the database; restore into a new project");
  for (const table of BACKUP_TABLES) {
    const rows = backup.tables[table].map((row) => (table === "employees" ? { ...row, user_id: null } : row));
    for (let i = 0; i < rows.length; i += 500) {
      const { error: insertError } = await db.from(table).insert(rows.slice(i, i + 500) as never);
      if (insertError) throw new Error(`${table}: ${insertError.message}`);
    }
  }
  // Connecting Google again sends the full history to a new sheet, so nothing has to wait now.
  const { error: outboxError } = await db.from("sheet_outbox")
    .update({ synced_at: new Date().toISOString() }).in("company_id", ids);
  if (outboxError) throw new Error(outboxError.message);
}
