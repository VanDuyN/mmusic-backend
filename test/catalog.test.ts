import type { Express } from "express";
import request from "supertest";
import { describe, expect, it } from "vitest";
import { albums, artists, categories, songs } from "../src/seed/catalog.js";
import { seed } from "../src/seed/seed.js";
import { createSeededApp, createTestApp } from "./helpers.js";

const ids = (rows: { _id: string }[]) => rows.map((row) => row._id);

describe("catalogue lists", () => {
  it.each([
    ["/getAllArist", artists],
    ["/getAllCategory", categories],
    ["/getAllAlbum", albums],
    ["/getAllSong", songs],
  ])("GET %s returns every row in order", async (path, expected) => {
    const { app } = await createSeededApp();
    const res = await request(app).get(path).expect(200);
    expect(res.body.status).toBe(true);
    expect(ids(res.body.success)).toEqual(expected.map((row) => row.id));
  });

  it("returns empty lists for an empty database", async () => {
    const { app } = await createTestApp();
    await request(app).get("/getAllSong").expect(200, { status: true, success: [], total: 0 });
  });

  it("uses the field names the app parses", async () => {
    const { app } = await createSeededApp();
    const [song, album] = await Promise.all([
      request(app)
        .post("/getSongByIds")
        .send({ ids: ["song-02"] }),
      request(app).get("/getAllAlbum"),
    ]);
    expect(song.body.success[0]).toEqual({
      _id: "song-02",
      name: "Đường Về Ngọn Đồi",
      idAtrist: ["artist-hai-dang", "artist-may-ha"],
      idCastegory: ["category-acoustic", "category-indie"],
      song: "audio/song-02.mp3",
      image: "images/songs/song-02.png",
      lirics: expect.stringContaining("đồi gió"),
      syncedLyrics: expect.stringContaining("[00:02.50]Con dốc"),
    });
    expect(album.body.success[0]).toMatchObject({
      idAtrist: "artist-hai-dang",
      song: ["song-01", "song-02", "song-03"],
    });
  });
});

describe("counting plays", () => {
  const plays = async (app: Express) => {
    const res = await request(app).get("/getAllAlbum").expect(200);
    return Object.fromEntries(
      res.body.success.map((album: { _id: string; plays: number }) => [album._id, album.plays]),
    );
  };

  it("adds up the plays of the songs of an album", async () => {
    const { app, db } = await createSeededApp();
    const [first, second] = albums;
    if (!first || !second) throw new Error("The demo has two albums");
    expect((await plays(app))[first.id]).toBe(0);

    for (const id of [first.songIds[0], first.songIds[0], first.songIds[1]]) {
      await request(app).post("/countPlay").send({ id }).expect(200, { status: true });
    }
    expect(await plays(app)).toMatchObject({ [first.id]: 3, [second.id]: 0 });

    // Loading the catalogue again does not start from zero.
    await seed(db, { demoAccount: null });
    expect((await plays(app))[first.id]).toBe(3);
  });

  it("refuses unknown songs", async () => {
    const { app } = await createSeededApp();
    await request(app).post("/countPlay").send({ id: "nope" }).expect(404);
    await request(app).post("/countPlay").send({}).expect(400);
  });
});

describe("songs by page and by text", () => {
  async function get(query: Record<string, string>) {
    const { app } = await createSeededApp();
    return request(app).get("/getAllSong").query(query);
  }

  it("walks through all songs, each once", async () => {
    const { app } = await createSeededApp();
    const seen: string[] = [];
    for (let offset = 0; offset < songs.length; offset += 5) {
      const res = await request(app).get("/getAllSong").query({ limit: 5, offset }).expect(200);
      expect(res.body.total).toBe(songs.length);
      seen.push(...ids(res.body.success));
    }
    expect(seen).toEqual(songs.map((song) => song.id));
  });

  it("skips without a limit, and is empty past the end", async () => {
    expect(ids((await get({ offset: "2" })).body.success)).toEqual(
      songs.slice(2).map((song) => song.id),
    );
    const past = await get({ offset: "9999" });
    expect(past.body).toEqual({ status: true, success: [], total: songs.length });
  });

  it("finds a song without case or accents", async () => {
    const res = await get({ q: "DUONG ve ngon" });
    expect(ids(res.body.success)).toEqual(["song-02"]);
    expect(res.body.total).toBe(1);
  });

  it("finds the songs of an artist, and counts beyond the page", async () => {
    const expected = songs.filter((song) => song.artistIds.includes("artist-may-ha"));
    const res = await get({ q: "mây hạ", limit: "1" });
    expect(ids(res.body.success)).toEqual([expected[0]?.id]);
    expect(res.body.total).toBe(expected.length);
  });

  it("finds words apart, in the name of the song and of its artist", async () => {
    const [song] = songs.filter(({ artistIds }) => artistIds.includes("artist-may-ha"));
    const lastWord = song?.name.split(" ").at(-1);
    const res = await get({ q: `ha  ${lastWord} may` });
    expect(ids(res.body.success)).toContain(song?.id);
    expect((await get({ q: `${lastWord} zzz` })).body.total).toBe(0);
  });

  describe("with many words", () => {
    const eight = "mot hai ba bon nam sau bay tam";

    async function find(q: string) {
      const { app, db } = await createSeededApp();
      await db.updateTable("songs").set({ name: eight }).where("id", "=", "song-05").execute();
      const res = await request(app).get("/getAllSong").query({ q }).expect(200);
      return ids(res.body.success);
    }

    it("ignores those after the first eight", async () => {
      expect(await find(eight)).toEqual(["song-05"]);
      expect(await find(`${eight} zzz`)).toEqual(["song-05"]);
      expect(await find(`zzz ${eight}`)).toEqual([]);
    });

    it("counts a repeated word once, whatever its case and accents", async () => {
      expect(await find("mot MOT một Một mot mot mot mot tam")).toEqual(["song-05"]);
      expect(await find("mot MOT một Một mot mot mot mot zzz")).toEqual([]);
    });
  });

  it("puts names that start with the text first", async () => {
    const { app, db } = await createSeededApp();
    await db
      .updateTable("songs")
      .set({ name: "Chiều Trên Sông" })
      .where("id", "=", "song-01")
      .execute();
    await db.updateTable("songs").set({ name: "Sông Dài" }).where("id", "=", "song-09").execute();
    const res = await request(app).get("/getAllSong").query({ q: "song", limit: 2 }).expect(200);
    expect(ids(res.body.success)).toEqual(["song-09", "song-01"]);
  });

  it("takes wildcards and quotes literally", async () => {
    for (const q of ["%", "_", "' OR 1=1 --"]) {
      expect((await get({ q })).body, q).toEqual({ status: true, success: [], total: 0 });
    }
  });

  it.each<Record<string, string>>([
    { limit: "0" },
    { limit: "501" },
    { limit: "x" },
    { limit: "" },
    { offset: "-1" },
    { q: " " },
  ])("answers 400 to %o", async (query) => {
    const res = await get(query);
    expect(res.status).toBe(400);
    expect(res.body.errors[0].field).toBe(Object.keys(query)[0]);
  });

  it("finds nothing for accents without a letter", async () => {
    const res = await request((await createSeededApp()).app)
      .get("/getAllSong")
      .query({ q: "\u0301" })
      .expect(200);
    expect(res.body).toMatchObject({ success: [], total: 0 });
  });
});

describe("lookups", () => {
  it("finds an artist, or answers 404", async () => {
    const { app } = await createSeededApp();
    const res = await request(app).post("/getArtistById").send({ id: "artist-may-ha" }).expect(200);
    expect(res.body.success.name).toBe("Mây Hạ");
    await request(app).post("/getArtistById").send({ id: "nobody" }).expect(404);
  });

  it("includes songs the artist only features on", async () => {
    const { app } = await createSeededApp();
    const res = await request(app).post("/getSongByIdArtist").send({ id: "artist-may-ha" });
    expect(ids(res.body.success)).toEqual(["song-02", "song-04", "song-05", "song-06", "song-12"]);
  });

  it("filters songs by category", async () => {
    const { app } = await createSeededApp();
    const res = await request(app).post("/getSongByIdCategory").send({ id: "category-folk" });
    expect(ids(res.body.success)).toEqual(["song-13", "song-14"]);
  });

  it("keeps the requested order and skips unknown ids", async () => {
    const { app } = await createSeededApp();
    const res = await request(app)
      .post("/getSongByIds")
      .send({ ids: ["song-09", "missing", "song-01"] })
      .expect(200);
    expect(ids(res.body.success)).toEqual(["song-09", "song-01"]);
  });

  it.each([
    ["/getArtistById", {}],
    ["/getSongByIdArtist", { id: { $ne: null } }],
    ["/getSongByIdCategory", { id: "" }],
    ["/getSongByIds", { ids: "song-01" }],
  ])("POST %s rejects an invalid body", async (path, body) => {
    const { app } = await createTestApp();
    const res = await request(app).post(path).send(body).expect(400);
    expect(res.body.status).toBe(false);
  });
});
