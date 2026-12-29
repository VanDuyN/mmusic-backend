import { mkdirSync, mkdtempSync, rmSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { afterEach, beforeEach, describe, expect, it } from "vitest";
import { type Database, openDatabase } from "../src/db/database.js";
import { UsersRepository } from "../src/modules/auth/users.repository.js";
import { CatalogRepository } from "../src/modules/catalog/catalog.repository.js";
import { importCatalogue } from "../src/seed/import.js";
import { seed } from "../src/seed/seed.js";

const catalogue = () => ({
  artists: [{ id: "a1", name: "An", image: "images/an.png" }],
  categories: [{ id: "c1", name: "Pop" }],
  songs: [
    { id: "s1", name: "One", audio: "audio/one.mp3", artistIds: ["a1"], categoryIds: ["c1"] },
    { id: "s2", name: "Two", audio: "audio/two.mp3", artistIds: ["a1"] },
  ],
  albums: [{ id: "b1", name: "Both", artistId: "a1", songIds: ["s2", "s1"] }],
});

/** The catalogue with other values in the first item of one kind. */
function withFirst(kind: keyof ReturnType<typeof catalogue>, values: object) {
  const content = catalogue();
  const [first, ...rest] = content[kind];
  return { ...content, [kind]: [{ ...first, ...values }, ...rest] };
}

describe("importing a catalogue", () => {
  let folder: string;
  let db: Database;

  beforeEach(async () => {
    folder = mkdtempSync(join(tmpdir(), "mmusic-import-"));
    for (const path of ["audio/one.mp3", "audio/two.mp3", "images/an.png"]) {
      mkdirSync(join(folder, path, ".."), { recursive: true });
      writeFileSync(join(folder, path), "x");
    }
    db = await openDatabase(":memory:");
  });

  afterEach(async () => {
    await db.destroy();
    rmSync(folder, { recursive: true });
  });

  const load = (content: unknown, replace = false) => {
    const file = join(folder, "catalogue.json");
    writeFileSync(file, typeof content === "string" ? content : JSON.stringify(content));
    return importCatalogue(db, file, { mediaPaths: [folder], replace });
  };
  const songIds = async () =>
    (await db.selectFrom("songs").select("id").orderBy("id").execute()).map((song) => song.id);

  it("writes everything in the file", async () => {
    expect(await load(catalogue())).toEqual({
      artists: 1,
      categories: 1,
      songs: 2,
      albums: 1,
      removed: 0,
    });
    const repository = new CatalogRepository(db);
    expect((await repository.albums())[0]).toMatchObject({ name: "Both", songIds: ["s2", "s1"] });
  });

  it("accepts the example of the documentation", async () => {
    const root = join(import.meta.dirname, "..");
    const done = await importCatalogue(db, join(root, "docs/examples/catalogue.json"), {
      // The first one is empty, like a MEDIA_PATH without the demo files.
      mediaPaths: [folder, join(root, "public")],
      replace: false,
    });
    expect(done.songs).toBe(1);
  });

  it("updates what is there and keeps the rest", async () => {
    await seed(db, { demoAccount: null });
    const demo = await songIds();
    await load(catalogue());
    const changed = withFirst("songs", { name: "Uno" });
    await load(`\uFEFF${JSON.stringify(changed)}`);

    expect(await songIds()).toEqual([...demo, "s1", "s2"].sort());
    const song = await db.selectFrom("songs").select("name").where("id", "=", "s1").execute();
    expect(song).toEqual([{ name: "Uno" }]);
  });

  it("replaces the old catalogue when asked, also in favourites", async () => {
    await seed(db, { demoAccount: null });
    const user = await new UsersRepository(db).create({
      name: "An",
      email: "an@example.com",
      passwordHash: "x",
    });
    const [demoSong] = await songIds();
    await db
      .insertInto("favourites")
      .values({ user_id: user?.id ?? "", song_id: demoSong ?? "", created_at: 1 })
      .execute();

    expect((await load(catalogue(), true)).removed).toBeGreaterThan(0);
    expect(await songIds()).toEqual(["s1", "s2"]);
    expect(await db.selectFrom("artists").select("id").execute()).toEqual([{ id: "a1" }]);
    expect(await db.selectFrom("favourites").selectAll().execute()).toEqual([]);
  });

  it("does not empty the catalogue", async () => {
    await expect(load({ artists: [] }, true)).rejects.toThrow("no songs");
  });

  it("names every missing file and writes nothing", async () => {
    const wrong = {
      ...withFirst("songs", { audio: "audio/gone.mp3" }),
      artists: withFirst("artists", { image: "images" }).artists,
    };
    await expect(load(wrong)).rejects.toThrow(/audio\/gone\.mp3\n {2}images$/);
    expect(await songIds()).toEqual([]);
  });

  it.each([
    ["an unknown artist", "songs", "artistIds", ["nobody"], 'no artist has the id "nobody"'],
    ["an unknown song", "albums", "songIds", ["s9"], 'no song has the id "s9"'],
    ["an id used twice", "songs", "id", "s2", '"s2" is used twice'],
    ["a song listed twice", "albums", "songIds", ["s1", "s1"], "listed twice"],
    ["a misspelt field", "songs", "lyric", "la", "lyric"],
    ["a path out of the folder", "songs", "audio", "audio/../../x", "must not contain"],
    ["a hidden file", "songs", "audio", "audio/.x.mp3", "start with a dot"],
    ["a full path", "songs", "audio", "/etc/hosts", "inside the media folder"],
    ["a web address", "songs", "audio", "https://x.test/a", "inside the media folder"],
  ] as const)("refuses %s", async (_, kind, field, value, message) => {
    await expect(load(withFirst(kind, { [field]: value }))).rejects.toThrow(message);
    expect(await songIds()).toEqual([]);
  });

  it("refuses what is not JSON", async () => {
    await expect(load("{")).rejects.toThrow("Cannot read");
  });
});
