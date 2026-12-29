import { afterEach, beforeEach, describe, expect, it } from "vitest";
import { type Database, openDatabase } from "../../src/db/database.js";
import { UsersRepository } from "../../src/modules/auth/users.repository.js";
import { CatalogRepository } from "../../src/modules/catalog/catalog.repository.js";
import { FavouritesRepository } from "../../src/modules/favourites/favourites.repository.js";
import { seed } from "../../src/seed/seed.js";

let db: Database;

beforeEach(async () => {
  db = await openDatabase(":memory:");
  await seed(db, { demoAccount: null });
});

afterEach(() => db.destroy());

const linh = { name: "Linh", email: "linh@example.com", passwordHash: "hash" };

describe("UsersRepository", () => {
  it("finds what it created", async () => {
    const users = new UsersRepository(db);
    const created = await users.create(linh);
    expect(created).toMatchObject(linh);
    expect(await users.findByEmail(linh.email)).toEqual(created);
    expect(await users.findById(created?.id ?? "")).toEqual(created);
    expect(await users.findById("nobody")).toBeUndefined();
  });

  it("does not replace an account with the same email", async () => {
    const users = new UsersRepository(db);
    const first = await users.create(linh);
    expect(await users.create({ ...linh, name: "Someone else" })).toBeUndefined();
    expect(await users.findByEmail(linh.email)).toEqual(first);
  });
});

describe("CatalogRepository", () => {
  it("returns songs in the order they were asked for, without the unknown ones", async () => {
    const catalog = new CatalogRepository(db);
    const [a, b] = (await catalog.songs()).map((song) => song.id) as [string, string];
    const found = await catalog.songsByIds([b, "nothing", a]);
    expect(found.map((song) => song.id)).toEqual([b, a]);
    expect(await catalog.songsByIds([])).toEqual([]);
  });

  it("filters songs by artist and by category", async () => {
    const catalog = new CatalogRepository(db);
    const [song] = await catalog.songs();
    const artistId = song?.artistIds[0] ?? "";
    const categoryId = song?.categoryIds[0] ?? "";
    const byArtist = await catalog.songsByArtist(artistId);
    const byCategory = await catalog.songsByCategory(categoryId);
    expect(byArtist.length).toBeGreaterThan(0);
    expect(byArtist.every((s) => s.artistIds.includes(artistId))).toBe(true);
    expect(byCategory.length).toBeGreaterThan(0);
    expect(byCategory.every((s) => s.categoryIds.includes(categoryId))).toBe(true);
  });

  it("lists only existing songs on an album", async () => {
    const catalog = new CatalogRepository(db);
    const ids = new Set((await catalog.songs()).map((song) => song.id));
    for (const album of await catalog.albums()) {
      expect(album.songIds.length).toBeGreaterThan(0);
      expect(album.songIds.every((id) => ids.has(id))).toBe(true);
    }
  });
});

describe("FavouritesRepository", () => {
  it("keeps one entry per user and song, newest first", async () => {
    const favourites = new FavouritesRepository(db);
    const user = await new UsersRepository(db).create(linh);
    const other = await new UsersRepository(db).create({ ...linh, email: "an@example.com" });
    const [a, b] = (await new CatalogRepository(db).songs()).map((s) => s.id) as [string, string];
    const [mine, theirs] = [user?.id ?? "", other?.id ?? ""];

    await favourites.add(mine, a);
    await favourites.add(mine, b);
    await favourites.add(mine, b);
    expect(await favourites.songIds(mine)).toEqual([b, a]);
    expect(await favourites.songIds(theirs)).toEqual([]);

    await favourites.remove(mine, b);
    await favourites.remove(mine, b);
    expect(await favourites.has(mine, a)).toBe(true);
    expect(await favourites.has(mine, b)).toBe(false);
  });
});
