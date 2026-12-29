import { readFileSync, statSync } from "node:fs";
import { join } from "node:path";
import { z } from "zod";
import type { Database } from "../db/database.js";
import { type Catalogue, catalogueSchema, removeOthers, writeCatalogue } from "./catalogue.js";

/** What is wrong with a catalogue file, for the person who wrote it. */
export class CatalogueError extends Error {}

export interface ImportOptions {
  /** The folders the server looks in; each file must be in one of them. */
  mediaPaths: string[];
  /** Also remove everything the file does not have. */
  replace: boolean;
}

export interface ImportResult {
  artists: number;
  categories: number;
  songs: number;
  albums: number;
  removed: number;
}

/** Loads a catalogue file into the database: all of it, or nothing. */
export async function importCatalogue(
  db: Database,
  file: string,
  { mediaPaths, replace }: ImportOptions,
): Promise<ImportResult> {
  const catalogue = readCatalogue(file);
  if (catalogue.songs.length === 0 && replace) {
    throw new CatalogueError("The file has no songs; refusing to replace the catalogue with it.");
  }

  const missing = [...mediaOf(catalogue)].filter(
    (path) => !mediaPaths.some((folder) => isFile(join(folder, path))),
  );
  if (missing.length > 0) {
    throw new CatalogueError(`Not found in ${mediaPaths.join(" or ")}:\n${list(missing)}`);
  }

  const removed = await db.transaction().execute(async (trx) => {
    await writeCatalogue(trx, catalogue);
    return replace ? removeOthers(trx, catalogue) : 0;
  });
  return {
    artists: catalogue.artists.length,
    categories: catalogue.categories.length,
    songs: catalogue.songs.length,
    albums: catalogue.albums.length,
    removed,
  };
}

function readCatalogue(file: string): Catalogue {
  let json: unknown;
  try {
    // Some editors put a byte order mark in front, which JSON does not allow.
    json = JSON.parse(readFileSync(file, "utf8").replace(/^\uFEFF/, ""));
  } catch (error) {
    throw new CatalogueError(`Cannot read ${file}: ${(error as Error).message}`);
  }
  const parsed = catalogueSchema.safeParse(json);
  if (!parsed.success) {
    throw new CatalogueError(`${file} is not a valid catalogue:\n${z.prettifyError(parsed.error)}`);
  }
  return parsed.data;
}

function mediaOf({ artists, categories, songs, albums }: Catalogue): Set<string> {
  const images = [artists, categories, songs, albums].flat().map((item) => item.image);
  return new Set([...songs.map((song) => song.audio), ...images.filter((image) => image !== "")]);
}

const isFile = (path: string) => statSync(path, { throwIfNoEntry: false })?.isFile() ?? false;

function list(items: string[]): string {
  const shown = items.slice(0, 20).map((item) => `  ${item}`);
  if (items.length > shown.length) shown.push(`  and ${items.length - shown.length} more`);
  return shown.join("\n");
}
