import { mkdirSync } from "node:fs";
import { dirname } from "node:path";
import { DatabaseSync } from "node:sqlite";
import { Kysely, SqliteDialect, sql } from "kysely";
import { type Migration, Migrator } from "kysely/migration";
import { foldText } from "../lib/fold-text.js";
import { migrations } from "./migrations.js";
import { nodeSqlite } from "./node-sqlite.js";
import type { Schema } from "./schema.js";

export type Database = Kysely<Schema>;

/** Opens the file, creating it when needed, and brings its tables up to date. */
export async function openDatabase(path: string): Promise<Database> {
  if (path !== ":memory:") mkdirSync(dirname(path), { recursive: true });
  const sqlite = new DatabaseSync(path);
  sqlite.exec("PRAGMA journal_mode = WAL; PRAGMA foreign_keys = ON; PRAGMA busy_timeout = 5000;");
  // SQLite only knows the case of ASCII letters.
  sqlite.function("fold_text", { deterministic: true }, (text) => foldText(String(text)));
  const db = new Kysely<Schema>({ dialect: new SqliteDialect({ database: nodeSqlite(sqlite) }) });
  try {
    await migrate(db);
    // node:sqlite waits on the only thread, so while the server is running a
    // long wait for another process, such as an import, would stop everything.
    sqlite.exec("PRAGMA busy_timeout = 1000;");
  } catch (error) {
    await db.destroy();
    throw error;
  }
  return db;
}

/**
 * Applies the migrations this database has not seen yet: all of them or, when
 * one fails or the process dies, none. Kysely does neither that nor locking
 * for SQLite, so both come from the transaction around it.
 */
export async function migrate(
  db: Database,
  all: Record<string, Migration> = migrations,
): Promise<void> {
  const migrator = new Migrator({ db, provider: { getMigrations: async () => all } });
  const known = await migrator.getMigrations();
  if (known.every((migration) => migration.executedAt)) return;

  await sql`BEGIN IMMEDIATE`.execute(db);
  const { error } = await migrator.migrateToLatest();
  if (error) {
    // SQLite has ended the transaction itself after some errors, a full disk
    // among them; the first error is the one to report.
    await sql`ROLLBACK`.execute(db).catch(() => {});
    throw error;
  }
  await sql`COMMIT`.execute(db);
}
