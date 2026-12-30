import { mkdtempSync, rmSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { DatabaseSync } from "node:sqlite";
import { sql } from "kysely";
import request from "supertest";
import { afterEach, beforeEach, describe, expect, it } from "vitest";
import { createApp } from "../src/app.js";
import { loadConfig } from "../src/config.js";
import { type Database, migrate, openDatabase } from "../src/db/database.js";
import { migrations } from "../src/db/migrations.js";

describe("openDatabase", () => {
  let folder: string;
  let file: string;
  beforeEach(() => {
    folder = mkdtempSync(join(tmpdir(), "mmusic-"));
    file = join(folder, "data", "test.db");
  });
  afterEach(() => rmSync(folder, { recursive: true }));

  const artist = { id: "a1", name: "An", image: "images/a.png" };

  it("creates the file, and keeps the data when opened again", async () => {
    const first = await openDatabase(file);
    await first.insertInto("artists").values(artist).execute();
    await first.destroy();

    const second = await openDatabase(file);
    const names = await second.selectFrom("artists").select("name").execute();
    await second.destroy();
    expect(names).toEqual([{ name: "An" }]);
  });

  it("takes over a database whose tables were made before the migrator", async () => {
    const path = join(folder, "old.db");
    const old = new DatabaseSync(path);
    old.exec(`CREATE TABLE users (id TEXT PRIMARY KEY, name TEXT NOT NULL,
                email TEXT NOT NULL UNIQUE, password_hash TEXT NOT NULL,
                image TEXT NOT NULL DEFAULT '', created_at TEXT NOT NULL DEFAULT '') STRICT;
              INSERT INTO users (id, name, email, password_hash)
              VALUES ('u1', 'Linh', 'linh@example.com', 'hash');
              PRAGMA user_version = 1;`);
    old.close();

    const db = await openDatabase(path);
    const users = await db.selectFrom("users").select("email").execute();
    expect(users).toEqual([{ email: "linh@example.com" }]);
    expect(await db.selectFrom("songs").select("id").execute()).toEqual([]);
    await db.destroy();
  });

  it("enforces foreign keys and undoes a failed transaction", async () => {
    const db = await openDatabase(":memory:");
    const work = db.transaction().execute(async (transaction) => {
      await transaction.insertInto("artists").values(artist).execute();
      await transaction
        .insertInto("albums")
        .values({ id: "b1", name: "B", image: "", artist_id: "missing" })
        .execute();
    });
    await expect(work).rejects.toThrow(/FOREIGN KEY/);
    const { rows } = await sql`SELECT 1 FROM artists`.execute(db);
    expect(rows).toEqual([]);
    await db.destroy();
  });

  it("leaves nothing behind when a migration fails, so the next start can succeed", async () => {
    const db = await openDatabase(file);
    const create = (table: string) => sql.raw(`CREATE TABLE ${table} (id TEXT)`);
    const next = (fails: boolean) => ({
      ...migrations,
      "998_first": { up: async (trx: Database) => void (await create("one").execute(trx)) },
      "999_second": {
        async up(trx: Database) {
          await create("two").execute(trx);
          if (fails) throw new Error("disk full");
        },
      },
    });
    const tables = () =>
      sql`SELECT name FROM sqlite_master WHERE name IN ('one', 'two') ORDER BY name`
        .execute(db)
        .then(({ rows }) => rows);

    await expect(migrate(db, next(true))).rejects.toThrow("disk full");
    expect(await tables()).toEqual([]);
    await migrate(db, next(false));
    expect(await tables()).toEqual([{ name: "one" }, { name: "two" }]);
    await db.destroy();
  });

  it("opens an up-to-date database while another process is writing", async () => {
    await (await openDatabase(file)).destroy();
    const other = new DatabaseSync(file);
    other.exec("BEGIN IMMEDIATE");
    const db = await openDatabase(file);
    await db.destroy();
    other.close();
  });

  it("finds the rows of a song through an index", async () => {
    const db = await openDatabase(":memory:");
    for (const table of [
      "favourites",
      "playlist_songs",
      "album_songs",
      "song_artists",
      "history",
    ]) {
      const { rows } = await sql<{ detail: string }>`
        EXPLAIN QUERY PLAN SELECT 1 FROM ${sql.table(table)} WHERE song_id = 's1'`.execute(db);
      expect(rows[0]?.detail, table).toMatch(/^SEARCH/);
    }
    await db.destroy();
  });

  it("answers 503 when another process keeps the database locked", async () => {
    const db = await openDatabase(file);
    const app = createApp({ config: loadConfig({ NODE_ENV: "test" }), db });
    const other = new DatabaseSync(file);
    other.exec("BEGIN IMMEDIATE");
    const account = { name: "Linh", email: "linh@example.com", password: "a long password" };
    const res = await request(app).post("/register").send(account).expect(503);
    expect(res.body.status).toBe(false);
    expect(res.headers["retry-after"]).toBe("5");
    other.exec("ROLLBACK");
    await request(app).post("/register").send(account).expect(201);
    other.close();
    await db.destroy();
  });
});
