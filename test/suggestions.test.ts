import request from "supertest";
import { describe, expect, it } from "vitest";
import { createSeededApp, signUp } from "./helpers.js";

async function setup() {
  const { app, db } = await createSeededApp();
  const { auth, email } = await signUp(app);
  const post = (path: string, body: object = {}, as: { Authorization?: string } = auth) =>
    request(app)
      .post(path)
      .set(as)
      .send({ email, ...body });
  const suggested = async (limit?: number): Promise<string[]> =>
    (await post("/getSuggestedSongs", { limit }).expect(200)).body.success;
  const { body } = await request(app).get("/getAllSong");
  const songs = body.success as { _id: string; idAtrist: string[]; idCastegory: string[] }[];
  return { app, db, post, suggested, songs };
}

describe("suggested songs", () => {
  it("start with an artist the user listens to, without the songs just heard", async () => {
    const { post, suggested, songs } = await setup();
    const heard = songs.find((song) =>
      songs.some((other) => other !== song && other.idAtrist[0] === song.idAtrist[0]),
    );
    await post("/syncHistory", { entries: [{ id: heard?._id, playedAt: 1 }] }).expect(200);
    const ids = await suggested(5);
    expect(ids).toHaveLength(5);
    expect(ids).not.toContain(heard?._id);
    const first = songs.find((song) => song._id === ids[0]);
    expect(first?.idAtrist).toContain(heard?.idAtrist[0]);
  });

  it("follow the favourites too", async () => {
    const { post, suggested, songs } = await setup();
    const liked = songs.at(-1);
    await post("/addFavourite", { id: liked?._id }).expect(200);
    const ids = await suggested(1);
    const first = songs.find((song) => song._id === ids[0]);
    const inCommon = [...(first?.idAtrist ?? []), ...(first?.idCastegory ?? [])].filter((id) =>
      [...(liked?.idAtrist ?? []), ...(liked?.idCastegory ?? [])].includes(id),
    );
    expect(inCommon).not.toEqual([]);
  });

  it("are the most played ones for a new user, and never a hidden one", async () => {
    const { app, db, suggested, songs } = await setup();
    await request(app).post("/countPlay").send({ id: "song-05" }).expect(200);
    expect((await suggested())[0]).toBe("song-05");
    await db.updateTable("songs").set({ hidden: 1 }).where("id", "=", "song-05").execute();
    expect((await suggested(50)).toSorted()).toEqual(
      songs
        .map((song) => song._id)
        .filter((id) => id !== "song-05")
        .toSorted(),
    );
  });

  it("belong to one account", async () => {
    const { app, post } = await setup();
    await post("/getSuggestedSongs", {}, {}).expect(401);
    const other = await signUp(app, {
      name: "An",
      email: "an@example.com",
      password: "a long password",
    });
    await post("/getSuggestedSongs", {}, other.auth).expect(403);
  });
});
