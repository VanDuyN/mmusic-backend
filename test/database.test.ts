import { mkdtempSync, rmSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { DatabaseSync } from "node:sqlite";
import { sql } from "kysely";
import { afterEach, beforeEach, describe, expect, it } from "vitest";
import { openDatabase } from "../src/db/database.js";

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
});
