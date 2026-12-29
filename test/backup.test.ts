import { existsSync, mkdtempSync, readdirSync, rmSync, statSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { afterEach, beforeEach, expect, test } from "vitest";
import { BackupError, backupDatabase } from "../src/db/backup.js";
import { type Database, openDatabase } from "../src/db/database.js";
import { seed } from "../src/seed/seed.js";

let folder: string;
let path: string;
let db: Database;

beforeEach(async () => {
  folder = mkdtempSync(join(tmpdir(), "mmusic-backup-"));
  path = join(folder, "mmusic.db");
  db = await openDatabase(path);
  await seed(db, { demoAccount: null });
});

afterEach(async () => {
  await db.destroy();
  rmSync(folder, { recursive: true, force: true });
});

const countSongs = async (database: Database) =>
  (await database.selectFrom("songs").select("id").execute()).length;

test("copies a database that is in use, and the copy can be opened", async () => {
  const target = join(folder, "backups", "today.db");
  backupDatabase(path, target);
  const before = await countSongs(db);
  await db.deleteFrom("songs").execute();

  const copy = await openDatabase(target);
  expect(before).toBeGreaterThan(0);
  expect(await countSongs(copy)).toBe(before);
  await copy.destroy();
  expect(await countSongs(db)).toBe(0);
});

test("leaves one file, readable by its owner only", () => {
  const target = join(folder, "backups", "today.db");
  backupDatabase(path, target);
  expect(readdirSync(join(folder, "backups"))).toEqual(["today.db"]);
  if (process.platform !== "win32") expect(statSync(target).mode & 0o777).toBe(0o600);
});

test("never replaces a file", () => {
  const target = join(folder, "today.db");
  writeFileSync(target, "older backup");
  expect(() => backupDatabase(path, target)).toThrow(BackupError);
  expect(statSync(target).size).toBe("older backup".length);
});

test("says so when there is no database, and creates nothing", () => {
  const missing = join(folder, "typo.db");
  const target = join(folder, "today.db");
  expect(() => backupDatabase(missing, target)).toThrow("no database");
  expect(existsSync(missing)).toBe(false);
  expect(existsSync(target)).toBe(false);
});

test("a source that is not a database leaves nothing behind", () => {
  const source = join(folder, "broken.db");
  writeFileSync(source, "not a database at all, but long enough to have a header ".repeat(20));
  const target = join(folder, "today.db");
  expect(() => backupDatabase(source, target)).toThrow();
  expect(readdirSync(folder).filter((name) => name.startsWith("today"))).toEqual([]);
});
