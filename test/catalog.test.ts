import request from "supertest";
import { describe, expect, it } from "vitest";
import { albums, artists, categories, songs } from "../src/seed/catalog.js";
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
    await request(app).get("/getAllSong").expect(200, { status: true, success: [] });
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
    });
    expect(album.body.success[0]).toMatchObject({
      idAtrist: "artist-hai-dang",
      song: ["song-01", "song-02", "song-03"],
    });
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
