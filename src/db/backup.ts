import { existsSync, mkdirSync, renameSync, rmSync, writeFileSync } from "node:fs";
import { dirname, resolve } from "node:path";
import { DatabaseSync } from "node:sqlite";

/** The backup could not be made, for a reason the user can do something about. */
export class BackupError extends Error {}

/**
 * Copies the database as it is at this moment into a new file. The server can
 * keep running: SQLite reads a snapshot, which copying the file by hand while
 * it is written to would not give.
 */
export function backupDatabase(databasePath: string, target: string): void {
  // Opening a file that is missing would create an empty one and back that up.
  if (!existsSync(databasePath)) throw new BackupError(`There is no database at ${databasePath}`);
  if (existsSync(target)) throw new BackupError(`${target} already exists`);
  mkdirSync(dirname(resolve(target)), { recursive: true });

  // Under another name until it is complete and checked, so that a file with
  // the asked name is always a good one.
  const partial = `${target}.partial`;
  rmSync(partial, { force: true });
  try {
    // It will hold email addresses and password hashes, so it is private from
    // the start. SQLite accepts a file that exists as long as it is empty.
    writeFileSync(partial, "", { mode: 0o600, flag: "wx" });
    const source = new DatabaseSync(databasePath, { readOnly: true });
    try {
      source.exec("PRAGMA busy_timeout = 5000;");
      source.prepare("VACUUM INTO ?").run(partial);
    } finally {
      source.close();
    }
    check(partial);
    renameSync(partial, target);
  } catch (error) {
    rmSync(partial, { force: true });
    throw error;
  }
}

function check(path: string): void {
  const copy = new DatabaseSync(path, { readOnly: true });
  try {
    const answer = copy.prepare("PRAGMA integrity_check").get();
    if (answer?.integrity_check !== "ok") {
      throw new BackupError(`The database is damaged: ${answer?.integrity_check}`);
    }
  } finally {
    copy.close();
  }
}
