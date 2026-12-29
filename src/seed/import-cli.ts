import { parseArgs } from "node:util";
import { bundledMediaPath, loadConfig, loadEnvFile } from "../config.js";
import { openDatabase } from "../db/database.js";
import { CatalogueError, importCatalogue } from "./import.js";

const USAGE = `Usage: npm run catalogue:import -- <catalogue.json> [--replace]

  --replace  also remove everything that is not in the file, demo songs included`;

function readArguments(): { file: string; replace: boolean } {
  try {
    const { positionals, values } = parseArgs({
      allowPositionals: true,
      options: { replace: { type: "boolean", default: false } },
    });
    const [file, ...rest] = positionals;
    if (file && rest.length === 0) return { file, replace: values.replace };
  } catch {
    // An unknown option: the usage says which ones there are.
  }
  console.error(USAGE);
  process.exit(2);
}

const { file, replace } = readArguments();
loadEnvFile();
const config = loadConfig();
const db = await openDatabase(config.databasePath);
try {
  const mediaPaths = [...new Set([config.mediaPath, bundledMediaPath])];
  const done = await importCatalogue(db, file, { mediaPaths, replace });
  console.log(
    `${config.databasePath}: ${done.artists} artists, ${done.categories} categories, ` +
      `${done.songs} songs and ${done.albums} albums written, ${done.removed} old items removed.`,
  );
} catch (error) {
  if (!(error instanceof CatalogueError)) throw error;
  console.error(error.message);
  process.exitCode = 1;
} finally {
  await db.destroy();
}
