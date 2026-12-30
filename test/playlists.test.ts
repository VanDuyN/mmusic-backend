import request from "supertest";
import { describe, expect, it } from "vitest";
import { PlaylistsRepository } from "../src/modules/playlists/playlists.repository.js";
import { createSeededApp, signUp } from "./helpers.js";

async function setup() {
  const { app, db } = await createSeededApp();
  const { auth, email } = await signUp(app);
  const post = (path: string, body: object = {}) =>
    request(app)
      .post(path)
      .set(auth)
      .send({ email, ...body });
  const create = async (name = "Running") => {
    const res = await post("/createPlaylist", { name }).expect(201);
    return res.body.success as { _id: string; name: string; songs: string[] };
  };
  const all = async () => (await post("/getAllPlaylist").expect(200)).body.success;
  return { app, db, post, create, all };
}

describe("playlists", () => {
  it("lists the newest first, each with its songs in order", async () => {
    const { post, create, all } = await setup();
    const older = await create("Older");
    const newer = await create("  Newer ");
    for (const songId of ["song-03", "song-01"]) {
      await post("/addSongToPlaylist", { id: older._id, songId }).expect(200);
    }
    expect(await all()).toEqual([
      { _id: newer._id, name: "Newer", songs: [], shareCode: null },
      { _id: older._id, name: "Older", songs: ["song-03", "song-01"], shareCode: null },
    ]);
  });

  it("answers a change with the changed playlist, also when repeated", async () => {
    const { post, create } = await setup();
    const { _id: id } = await create();
    for (let i = 0; i < 2; i++) {
      const added = await post("/addSongToPlaylist", { id, songId: "song-01" }).expect(200);
      expect(added.body.success.songs).toEqual(["song-01"]);
    }
    const renamed = await post("/renamePlaylist", { id, name: "Walking" }).expect(200);
    expect(renamed.body.success).toEqual({
      _id: id,
      name: "Walking",
      songs: ["song-01"],
      shareCode: null,
    });
    for (let i = 0; i < 2; i++) {
      const removed = await post("/removeSongFromPlaylist", { id, songId: "song-01" }).expect(200);
      expect(removed.body.success.songs).toEqual([]);
    }
  });

  it("moves a song, also when repeated or past the end", async () => {
    const { post, create } = await setup();
    const { _id: id } = await create();
    for (const songId of ["song-01", "song-02", "song-03", "song-04"]) {
      await post("/addSongToPlaylist", { id, songId }).expect(200);
    }
    const move = async (songId: string, to: number) => {
      const res = await post("/moveSongInPlaylist", { id, songId, to }).expect(200);
      return res.body.success.songs.map((song: string) => song.slice(-1)).join("");
    };
    expect(await move("song-01", 2)).toBe("2314");
    expect(await move("song-01", 2)).toBe("2314");
    expect(await move("song-04", 0)).toBe("4231");
    expect(await move("song-04", 400)).toBe("2314");
    expect(await move("song-05", 0)).toBe("2314");
    // A song added afterwards still comes last.
    const added = await post("/addSongToPlaylist", { id, songId: "song-05" }).expect(200);
    expect(added.body.success.songs.at(-1)).toBe("song-05");
    for (const to of [-1, 1.5, "1", undefined]) {
      await post("/moveSongInPlaylist", { id, songId: "song-01", to }).expect(400);
    }
  });

  it("deletes a playlist and keeps the songs", async () => {
    const { app, post, create, all } = await setup();
    const { _id: id } = await create();
    await post("/addSongToPlaylist", { id, songId: "song-01" }).expect(200);
    await post("/deletePlaylist", { id }).expect(200, { status: true });
    await post("/deletePlaylist", { id }).expect(200);
    expect(await all()).toEqual([]);
    const songs = await request(app)
      .post("/getSongByIds")
      .send({ ids: ["song-01"] });
    expect(songs.body.success).toHaveLength(1);
  });

  it("refuses a missing playlist, a missing song and an empty name", async () => {
    const { post, create } = await setup();
    const { _id: id } = await create();
    await post("/addSongToPlaylist", { id: "nope", songId: "song-01" }).expect(404);
    await post("/addSongToPlaylist", { id, songId: "nope" }).expect(404);
    await post("/renamePlaylist", { id: "nope", name: "A" }).expect(404);
    await post("/createPlaylist", { name: "   " }).expect(400);
  });

  it("keeps the playlists of others out of reach", async () => {
    const { app, post, create, all } = await setup();
    const { _id: id } = await create("Mine");
    await post("/addSongToPlaylist", { id, songId: "song-01" }).expect(200);
    const other = await signUp(app, {
      name: "An",
      email: "an@example.com",
      password: "a long password",
    });
    const send = (path: string, body: object = {}) =>
      request(app)
        .post(path)
        .set(other.auth)
        .send({ email: other.email, id, songId: "song-02", name: "Theirs", ...body });

    for (const path of ["/renamePlaylist", "/addSongToPlaylist", "/removeSongFromPlaylist"]) {
      await send(path).expect(404);
    }
    await send("/removeSongFromPlaylist", { songId: "song-01" }).expect(404);
    await send("/moveSongInPlaylist", { songId: "song-01", to: 0 }).expect(404);
    await send("/deletePlaylist").expect(200);
    expect((await send("/getAllPlaylist")).body.success).toEqual([]);
    expect(await all()).toEqual([{ _id: id, name: "Mine", songs: ["song-01"], shareCode: null }]);
  });

  it("limits how many playlists one account makes", async () => {
    const { db, create } = await setup();
    await create();
    const { id } = await db.selectFrom("users").select("id").executeTakeFirstOrThrow();
    const repository = new PlaylistsRepository(db);
    expect(await repository.create(id, "Second", 2)).toMatchObject({ name: "Second" });
    expect(await repository.create(id, "Third", 2)).toBeUndefined();
  });

  it("limits how many songs a playlist holds, also for requests at the same time", async () => {
    const { db, post, create, all } = await setup();
    const { _id: id } = await create();
    const song = await db
      .selectFrom("songs")
      .selectAll()
      .where("id", "=", "song-01")
      .executeTakeFirstOrThrow();
    const fillers = Array.from({ length: 499 }, (_, i) => ({ ...song, id: `filler-${i}` }));
    for (let i = 0; i < fillers.length; i += 50) {
      const some = fillers.slice(i, i + 50);
      await db.insertInto("songs").values(some).execute();
      const rows = some.map((it, at) => ({ playlist_id: id, song_id: it.id, position: i + at }));
      await db.insertInto("playlist_songs").values(rows).execute();
    }
    const answers = await Promise.all(
      ["song-01", "song-02"].map((songId) => post("/addSongToPlaylist", { id, songId })),
    );
    expect(answers.map((res) => res.status).sort()).toEqual([200, 409]);
    expect((await all())[0].songs).toHaveLength(500);
    // One that is there already is no error.
    await post("/addSongToPlaylist", { id, songId: "filler-0" }).expect(200);
  });
});
