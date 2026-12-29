import { mkdirSync } from "node:fs";
import { dirname } from "node:path";
import { DatabaseSync } from "node:sqlite";
import { Kysely, SqliteDialect } from "kysely";
import { Migrator } from "kysely/migration";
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
  } catch (error) {
    await db.destroy();
    throw error;
  }
  return db;
}

/** Applies the migrations this database has not seen yet. */
export async function migrate(db: Database): Promise<void> {
  const migrator = new Migrator({ db, provider: { getMigrations: async () => migrations } });
  const { error } = await migrator.migrateToLatest();
  if (error) throw error;
}
