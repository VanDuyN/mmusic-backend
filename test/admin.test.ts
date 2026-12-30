import { existsSync, mkdirSync, readdirSync, writeFileSync } from "node:fs";
import { join } from "node:path";
import { sql } from "kysely";
import request from "supertest";
import { describe, expect, it } from "vitest";
import { operations } from "../src/api-document.js";
import type { Config } from "../src/config.js";
import { createSeededApp, files, signUp, signUpAdmin, temporaryFolder } from "./helpers.js";

type Method = "get" | "post" | "put" | "patch" | "delete";

async function setup(overrides: Partial<Config> = {}) {
  const mediaPath = temporaryFolder();
  const { app, db } = await createSeededApp({ mediaPath, ...overrides });
  const { auth } = await signUpAdmin(app, db);
  const admin = (method: Method, path: string) => request(app)[method](`/admin${path}`).set(auth);
  const upload = (kind: "image" | "audio", body: Buffer) =>
    admin("post", `/uploads/${kind}`).type("bin").send(body);
  return { app, db, admin, upload, mediaPath };
}

const names = (items: { name: string }[]) => items.map(({ name }) => name);

describe("the administration", () => {
  it("is closed to everybody else", async () => {
    const { app } = await setup();
    const { auth } = await signUp(app);
    for (const { method, path } of operations.filter(({ needsAdmin }) => needsAdmin)) {
      await request(app)[method](path).expect(401);
      const res = await request(app)[method](path).set(auth);
      expect(res.status, path).toBe(403);
    }
    await request(app).get("/admin/nothing").set(auth).expect(403);
  });

  it("ends at once for somebody who is no longer an administrator", async () => {
    const { admin, db } = await setup();
    const res = await admin("get", "/me").expect(200);
    expect(res.body.data).toMatchObject({ email: "admin@example.com", role: "admin" });
    await sql`UPDATE users SET role = 'user'`.execute(db);
    await admin("get", "/me").expect(403);
  });
});

describe("the lists", () => {
  it("search without case and accents, in artists too", async () => {
    const { admin } = await setup();
    const byArtist = await admin("get", "/songs").query({ q: "HAI DANG" }).expect(200);
    expect(byArtist.body.total).toBeGreaterThan(0);
    for (const { artists } of byArtist.body.data) expect(names(artists)).toContain("Hải Đăng");
    const albums = await admin("get", "/albums").query({ q: "ao vang" }).expect(200);
    expect(names(albums.body.data)).toEqual(["Áo Vàng"]);
    const none = await admin("get", "/artists").query({ q: "nobody" }).expect(200);
    expect(none.body).toEqual({ status: true, data: [], total: 0 });
  });

  it("go page by page without a gap", async () => {
    const { admin } = await setup();
    const all = await admin("get", "/songs").query({ limit: 100, sort: "name" });
    const pages = [];
    for (let offset = 0; offset < all.body.total; offset += 5) {
      const page = await admin("get", "/songs").query({ limit: 5, offset, sort: "name" });
      expect(page.body.total).toBe(all.body.total);
      pages.push(...page.body.data);
    }
    expect(pages).toEqual(all.body.data);
  });

  it("filter and sort", async () => {
    const { admin, app } = await setup();
    await request(app).post("/countPlay").send({ id: "song-05" }).expect(200);
    const played = await admin("get", "/songs").query({ sort: "plays", limit: 1 });
    expect(played.body.data[0]).toMatchObject({ id: "song-05", plays: 1 });

    await admin("patch", "/songs/song-05").send({ hidden: true }).expect(200);
    const hidden = await admin("get", "/songs").query({ visibility: "hidden" });
    expect(hidden.body).toMatchObject({ total: 1, data: [{ id: "song-05", hidden: true }] });
    const visible = await admin("get", "/songs").query({ visibility: "visible" });
    expect(visible.body.total).toBe(16);

    const ofCategory = await admin("get", "/songs").query({ categoryId: "category-piano" });
    for (const { categories } of ofCategory.body.data) expect(names(categories)).toContain("Piano");
    const albums = await admin("get", "/albums").query({ artistId: "artist-hai-dang" });
    expect(names(albums.body.data)).toContain("Mưa Bóng Mây");
    const ofArtist = await admin("get", "/songs").query({ artistId: "artist-hai-dang" });
    const artist = await admin("get", "/artists/artist-hai-dang");
    expect(artist.body.data.songs).toBe(ofArtist.body.total);
    expect(artist.body.data.albums).toBe(albums.body.total);
  });

  it("refuse a page that is too long", async () => {
    const { admin } = await setup();
    const res = await admin("get", "/songs").query({ limit: 101 }).expect(400);
    expect(res.body.errors[0].field).toBe("limit");
  });
});

describe("editing the catalogue", () => {
  it("adds a song that the app then shows", async () => {
    const { admin, app } = await setup();
    const song = {
      name: " Mới ",
      audio: "audio/song-01.mp3",
      image: "images/songs/song-01.png",
      lyrics: "La la",
      artistIds: ["artist-may-ha", "artist-hai-dang"],
      categoryIds: ["category-indie"],
    };
    const { body } = await admin("post", "/songs").send(song).expect(201);
    expect(body.data).toMatchObject({ name: "Mới", hidden: false, plays: 0, favourites: 0 });
    expect(names(body.data.artists)).toEqual(["Mây Hạ", "Hải Đăng"]);
    const seen = await request(app)
      .post("/getSongByIds")
      .send({ ids: [body.data.id] });
    expect(seen.body.success).toMatchObject([
      { name: "Mới", idAtrist: song.artistIds, idCastegory: song.categoryIds },
    ]);

    const changed = { ...song, name: "Khác", artistIds: ["artist-hai-dang"], categoryIds: [] };
    const res = await admin("put", `/songs/${body.data.id}`).send(changed).expect(200);
    expect(res.body.data).toMatchObject({ name: "Khác", categories: [] });
    expect(names(res.body.data.artists)).toEqual(["Hải Đăng"]);
  });

  it("keeps synced lyrics until they are sent again", async () => {
    const { admin, app } = await setup();
    const song = { name: "Mới", audio: "audio/song-01.mp3", artistIds: ["artist-may-ha"] };
    const syncedLyrics = "[00:01.00]Một\r\n[00:02.50]Hai";
    const { body } = await admin("post", "/songs")
      .send({ ...song, syncedLyrics })
      .expect(201);
    expect(body.data.syncedLyrics).toBe("[00:01.00]Một\n[00:02.50]Hai");
    const seen = await request(app)
      .post("/getSongByIds")
      .send({ ids: [body.data.id] });
    expect(seen.body.success).toMatchObject([
      { lirics: "Một\nHai", syncedLyrics: "[00:01.00]Một\n[00:02.50]Hai" },
    ]);

    // What an administration from before this field sends.
    const path = `/songs/${body.data.id}`;
    const kept = await admin("put", path)
      .send({ ...song, lyrics: "La la" })
      .expect(200);
    expect(kept.body.data).toMatchObject({
      lyrics: "La la",
      syncedLyrics: "[00:01.00]Một\n[00:02.50]Hai",
    });
    const removed = await admin("put", path)
      .send({ ...song, syncedLyrics: "" })
      .expect(200);
    expect(removed.body.data.syncedLyrics).toBe("");
  });

  it("keeps the order of an album's songs", async () => {
    const { admin } = await setup();
    const songIds = ["song-09", "song-02", "song-05"];
    const album = { name: "Mix", artistId: "artist-may-ha", songIds };
    const { body } = await admin("post", "/albums").send(album).expect(201);
    expect(body.data.songs.map(({ id }: { id: string }) => id)).toEqual(songIds);
    const reordered = { ...album, songIds: songIds.toReversed() };
    const res = await admin("put", `/albums/${body.data.id}`).send(reordered).expect(200);
    expect(res.body.data.songs.map(({ id }: { id: string }) => id)).toEqual(reordered.songIds);
  });

  it("names the field that is wrong", async () => {
    const { admin } = await setup();
    const good = { name: "New", audio: "audio/song-01.mp3", artistIds: ["artist-may-ha"] };
    const wrong: [string, unknown][] = [
      ["name", " "],
      ["name", "x".repeat(201)],
      ["audio", "audio/absent.mp3"],
      ["audio", "../package.json"],
      ["audio", ""],
      ["image", "images/absent.png"],
      ["lyrics", "x".repeat(30_001)],
      ["syncedLyrics", "x".repeat(30_001)],
      ["syncedLyrics", "[00:01.00]One\nTwo"],
      ["artistIds", []],
      ["artistIds", ["nobody"]],
      ["artistIds", ["artist-may-ha", "artist-may-ha"]],
      ["categoryIds", ["nothing"]],
    ];
    for (const [field, value] of wrong) {
      const res = await admin("post", "/songs").send({ ...good, [field]: value });
      expect(res.status, field).toBe(400);
      expect(res.body.errors[0].field, field).toContain(field);
    }
    const album = { name: "New", artistId: "nobody", songIds: ["song-01"] };
    await admin("post", "/albums").send(album).expect(400);
    await admin("post", "/albums")
      .send({ ...album, artistId: "artist-may-ha", songIds: ["absent"] })
      .expect(400);
  });

  it("knows what does not exist", async () => {
    const { admin } = await setup();
    const song = { name: "New", audio: "audio/song-01.mp3", artistIds: ["artist-may-ha"] };
    const bodies = {
      songs: song,
      artists: { name: "New" },
      categories: { name: "New" },
      albums: { name: "New", artistId: "artist-may-ha" },
    };
    for (const [kind, body] of Object.entries(bodies)) {
      await admin("get", `/${kind}/absent`).expect(404);
      await admin("put", `/${kind}/absent`).send(body).expect(404);
      await admin("patch", `/${kind}/absent`).send({ hidden: true }).expect(404);
      // So that a second attempt does no harm.
      await admin("delete", `/${kind}/absent`).expect(200);
    }
  });

  it("deletes a song from everywhere", async () => {
    const { admin, app } = await setup();
    const { auth, email } = await signUp(app);
    await request(app).post("/addFavourite").set(auth).send({ email, id: "song-01" }).expect(200);
    await admin("delete", "/songs/song-01").expect(200, { status: true });
    await admin("get", "/songs/song-01").expect(404);
    const { body } = await request(app).post("/getAllFavourite").set(auth).send({ email });
    expect(body.success).toEqual([]);
    const album = await admin("get", "/albums/album-mua-bong-may");
    expect(names(album.body.data.songs)).toHaveLength(2);
    await admin("delete", "/albums/album-mua-bong-may").expect(200);
    await admin("get", "/songs/song-02").expect(200);
    await admin("delete", "/categories/category-piano").expect(200);
  });

  it("deletes an artist only when nothing is left without one", async () => {
    const { admin } = await setup();
    const refused = await admin("delete", "/artists/artist-hai-dang").expect(409);
    expect(refused.body.success).toContain("1 albums");
    await admin("get", "/artists/artist-hai-dang").expect(200);

    const { body } = await admin("post", "/artists").send({ name: "Guest" }).expect(201);
    const { id } = body.data;
    const song = { name: "Duet", audio: "audio/song-01.mp3", artistIds: [id, "artist-may-ha"] };
    const duet = await admin("post", "/songs").send(song).expect(201);
    await admin("delete", `/artists/${id}`).expect(200);
    const left = await admin("get", `/songs/${duet.body.data.id}`);
    expect(names(left.body.data.artists)).toEqual(["Mây Hạ"]);
  });
});

describe("what is hidden", () => {
  it("is gone from the app and comes back", async () => {
    const { admin, app } = await setup();
    const { auth, email } = await signUp(app);
    const post = (path: string, body: object) =>
      request(app)
        .post(path)
        .set(auth)
        .send({ email, ...body });
    await post("/addFavourite", { id: "song-01" }).expect(200);
    const songs = async () => (await request(app).get("/getAllSong")).body.success.length;
    const before = await songs();

    await admin("patch", "/songs/song-01").send({ hidden: true }).expect(200);
    expect(await songs()).toBe(before - 1);
    expect((await post("/getSongByIds", { ids: ["song-01"] })).body.success).toEqual([]);
    expect((await post("/getAllFavourite", {})).body.success).toEqual([]);

    await admin("patch", "/songs/song-01").send({ hidden: false }).expect(200);
    expect(await songs()).toBe(before);
    expect((await post("/getAllFavourite", {})).body.success).toEqual(["song-01"]);
  });

  it("hides an artist's own songs and albums, but not a duet", async () => {
    const { admin, app } = await setup();
    await admin("patch", "/artists/artist-hai-dang").send({ hidden: true }).expect(200);
    const { body } = await request(app).get("/getAllSong");
    const hidden = await admin("get", "/songs").query({ artistId: "artist-hai-dang" });
    for (const { id, artists } of hidden.body.data) {
      const isShown = body.success.some((song: { _id: string }) => song._id === id);
      expect(isShown, id).toBe(artists.length > 1);
    }
    const own = await request(app).post("/getArtistById").send({ id: "artist-hai-dang" });
    expect(own.status === 404 || own.body.success.length === 0).toBe(true);
  });
});

describe("uploads", () => {
  it("stores a file that a song can use, until the song goes", async () => {
    const { admin, app, upload, mediaPath } = await setup();
    const image = (await upload("image", files.png).expect(201)).body.data.path;
    const audio = (await upload("audio", files.mp3).expect(201)).body.data.path;
    expect(image).toMatch(/^images\/uploads\/[0-9a-f-]{36}\.png$/);
    expect(audio).toMatch(/^audio\/uploads\/[0-9a-f-]{36}\.mp3$/);
    const served = await request(app).get(`/${image}`).expect(200);
    expect(served.body).toEqual(files.png);

    const song = { name: "New", audio, image, artistIds: ["artist-may-ha"] };
    const { id } = (await admin("post", "/songs").send(song).expect(201)).body.data;
    const artist = (await admin("post", "/artists").send({ name: "A", image })).body.data;
    await admin("delete", `/songs/${id}`).expect(200);
    expect(existsSync(join(mediaPath, audio))).toBe(false);
    expect(existsSync(join(mediaPath, image))).toBe(true);
    await admin("put", `/artists/${artist.id}`).send({ name: "A" }).expect(200);
    expect(existsSync(join(mediaPath, image))).toBe(false);
  });

  it("never deletes a file that was not uploaded", async () => {
    const { admin, mediaPath } = await setup();
    mkdirSync(join(mediaPath, "audio"));
    writeFileSync(join(mediaPath, "audio/mine.mp3"), files.mp3);
    const song = { name: "Mine", audio: "audio/mine.mp3", artistIds: ["artist-may-ha"] };
    const { body } = await admin("post", "/songs").send(song).expect(201);
    await admin("delete", `/songs/${body.data.id}`).expect(200);
    expect(existsSync(join(mediaPath, "audio/mine.mp3"))).toBe(true);
  });

  it("goes by the content, and leaves nothing of what it refuses", async () => {
    const { upload, mediaPath } = await setup();
    const accepted: ["image" | "audio", string, string][] = [
      ["image", "\xff\xd8\xff\xe0", "jpg"],
      ["image", "RIFF0000WEBPVP8 ", "webp"],
      ["audio", "\xff\xfb\x90\x00", "mp3"],
      ["audio", "\0\0\0 ftypM4A ", "m4a"],
      ["audio", "OggS", "ogg"],
      ["audio", "fLaC", "flac"],
      ["audio", "RIFF0000WAVEfmt ", "wav"],
    ];
    for (const [kind, start, extension] of accepted) {
      const res = await upload(kind, Buffer.from(start, "latin1")).expect(201);
      expect(res.body.data.path).toMatch(new RegExp(`\\.${extension}$`));
    }
    const count = readdirSync(join(mediaPath, "images/uploads")).length;
    for (const text of ["<svg onload='alert(1)'/>", "", "RIFF0000WAVEfmt ", "ID3"]) {
      await upload("image", Buffer.from(text)).expect(415);
    }
    await upload("image", Buffer.alloc(5 * 1024 * 1024 + 1)).expect(413);
    expect(readdirSync(join(mediaPath, "images/uploads"))).toHaveLength(count);
  });

  it("counts a body that does not say how long it is", async () => {
    const { admin, mediaPath } = await setup();
    const test = admin("post", "/uploads/image").set("transfer-encoding", "chunked");
    const piece = Buffer.alloc(1024 * 1024, files.png);
    for (let sent = 0; sent < 6; sent++) test.write(piece);
    await test.expect(413);
    expect(readdirSync(join(mediaPath, "images/uploads"))).toEqual([]);
  });

  it.each(["close", "keep-alive"])("answers a file that is too large: %s", async (connection) => {
    const { upload } = await setup();
    const started = performance.now();
    await upload("image", Buffer.alloc(20 * 1024 * 1024))
      .set("connection", connection)
      .expect(413);
    // A connection left busy is let go after five seconds at best.
    expect(performance.now() - started).toBeLessThan(4_000);
  });

  it("says so when the server cannot store files", async () => {
    const file = join(temporaryFolder(), "not-a-folder");
    writeFileSync(file, "");
    const { upload } = await setup({ mediaPath: file });
    const res = await upload("image", files.png).expect(503);
    expect(res.body.success).toContain("read-only");
  });
});

describe("accounts", () => {
  it("are found by name, email, state and role", async () => {
    const { admin, app } = await setup();
    await signUp(app, { name: "Đỗ Ánh", email: "anh@example.com", password: "a long password" });
    const find = async (query: object) =>
      names((await admin("get", "/users").query(query).expect(200)).body.data);
    expect(await find({ q: "do anh" })).toEqual(["Đỗ Ánh"]);
    expect(await find({ q: "ANH@" })).toEqual(["Đỗ Ánh"]);
    expect(await find({ role: "admin" })).toEqual(["Admin"]);
    expect(await find({ status: "locked" })).toEqual([]);
    expect(await find({ sort: "name", status: "active" })).toEqual(["Admin", "Đỗ Ánh"]);
    const { body } = await admin("get", "/users").query({ limit: 1 });
    expect(body).toMatchObject({ total: 2, data: [{ email: "anh@example.com" }] });
    expect(JSON.stringify(body)).not.toContain("assword");
  });

  it("are signed out when locked and can return when unlocked", async () => {
    const { admin, app } = await setup();
    const { auth, email } = await signUp(app);
    const login = () => request(app).post("/login").send({ email, password: "a long password" });
    const { id } = (await admin("get", "/users").query({ q: email })).body.data[0];
    expect((await admin("get", `/users/${id}`)).body.data).toMatchObject({ sessions: 1 });

    const locked = await admin("post", `/users/${id}/lock`).expect(200);
    expect(locked.body.data).toMatchObject({ locked: true, sessions: 0 });
    await request(app).post("/getDataUser").set(auth).send({ email }).expect(401);
    await login().expect(403);
    // Only who knows the password learns about the lock.
    await request(app).post("/login").send({ email, password: "a wrong password" }).expect(401);

    await admin("post", `/users/${id}/unlock`).expect(200);
    await login().expect(200);
  });

  it("of administrators cannot be locked", async () => {
    const { admin } = await setup();
    const { id } = (await admin("get", "/me")).body.data;
    await admin("post", `/users/${id}/lock`).expect(409);
    await admin("post", "/users/absent/lock").expect(404);
    await admin("get", "/users/absent").expect(404);
  });
});

describe("the figures", () => {
  it("count everything", async () => {
    const { admin, app } = await setup();
    const { auth, email } = await signUp(app);
    await request(app).post("/addFavourite").set(auth).send({ email, id: "song-02" });
    await request(app).post("/countPlay").send({ id: "song-03" });
    await admin("patch", "/songs/song-03").send({ hidden: true });
    const { data } = (await admin("get", "/stats").expect(200)).body;
    expect(data).toMatchObject({
      songs: { total: 17, hidden: 1 },
      users: { total: 2, locked: 0 },
      ...{ plays: 1, favourites: 1, playlists: 0 },
      mostLiked: [{ id: "song-02", favourites: 1 }],
      mostPlayed: [{ id: "song-03", plays: 1, hidden: true }],
    });
    expect(data.signUps).toHaveLength(30);
    expect(data.signUps.at(-1).count).toBe(2);
  });

  it("count days where the reader lives", async () => {
    const { admin, db } = await setup();
    // 23:00 in UTC is already the next day in Vietnam.
    await sql`UPDATE users SET created_at = datetime('now', 'start of day', '-1 hour')`.execute(db);
    const days = async (utcOffset: number) =>
      (await admin("get", "/stats").query({ days: 3, utcOffset })).body.data.signUps;
    const yesterday = new Date(Date.now() - 86_400_000).toISOString().slice(0, 10);
    const today = new Date().toISOString().slice(0, 10);
    const dayOf = (list: { day: string; count: number }[]) => list.find(({ count }) => count)?.day;
    expect(dayOf(await days(0))).toBe(yesterday);
    expect(dayOf(await days(420))).toBe(today);
    await admin("get", "/stats").query({ days: 0 }).expect(400);
  });
});
