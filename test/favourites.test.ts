import { sql } from "kysely";
import request from "supertest";
import { describe, expect, it } from "vitest";
import { createSeededApp, signUp } from "./helpers.js";

async function setup() {
  const { app, db } = await createSeededApp();
  const { auth, email } = await signUp(app);
  const post = (path: string, body: object = {}) =>
    request(app)
      .post(path)
      .set(auth)
      .send({ email, ...body });
  return { app, db, post, email };
}

describe("favourites", () => {
  it("adds, checks, lists and removes a song", async () => {
    const { post } = await setup();
    await post("/checkFavourite", { id: "song-01" }).expect(200, { status: false });
    await post("/addFavourite", { id: "song-01" }).expect(200, { status: true });
    await post("/checkFavourite", { id: "song-01" }).expect(200, { status: true });
    await post("/getAllFavourite").expect(200, { status: true, success: ["song-01"] });
    await post("/deleteFavourite", { id: "song-01" }).expect(200, { status: true });
    await post("/getAllFavourite").expect(200, { status: true, success: [] });
  });

  it("can be repeated safely", async () => {
    const { post } = await setup();
    await post("/addFavourite", { id: "song-01" }).expect(200);
    await post("/addFavourite", { id: "song-01" }).expect(200);
    await post("/getAllFavourite").expect(200, { status: true, success: ["song-01"] });
    await post("/deleteFavourite", { id: "song-02" }).expect(200);
  });

  it("lists the newest first", async () => {
    const { post, db } = await setup();
    await post("/addFavourite", { id: "song-01" });
    await post("/addFavourite", { id: "song-03" });
    await db
      .updateTable("favourites")
      .set({ created_at: 1 })
      .where("song_id", "=", "song-01")
      .execute();
    await post("/getAllFavourite").expect(200, { status: true, success: ["song-03", "song-01"] });
  });

  it("rejects a song that does not exist", async () => {
    const { post } = await setup();
    await post("/addFavourite", { id: "missing" }).expect(404);
  });

  it.each(["/getAllFavourite", "/checkFavourite", "/addFavourite", "/deleteFavourite"])(
    "%s needs the caller's own account",
    async (path) => {
      const { app, post, email } = await setup();
      await request(app).post(path).send({ email, id: "song-01" }).expect(401);
      await post(path, { id: "song-01", email: "someone@example.com" }).expect(403);
    },
  );

  it("keeps accounts apart", async () => {
    const { app, post } = await setup();
    await post("/addFavourite", { id: "song-01" });
    const other = await signUp(app, {
      name: "Minh",
      email: "minh@example.com",
      password: "another password",
    });
    await request(app)
      .post("/getAllFavourite")
      .set(other.auth)
      .send({ email: other.email })
      .expect(200, { status: true, success: [] });
  });

  it("answers 404 when the song is removed during the request", async () => {
    const { app, db } = await createSeededApp();
    const { auth, email } = await signUp(app);
    // As an import does, right after the song was found.
    await sql`
      CREATE TRIGGER removed_meanwhile BEFORE INSERT ON favourites
      BEGIN DELETE FROM songs WHERE id = NEW.song_id; END
    `.execute(db);
    const res = await request(app)
      .post("/addFavourite")
      .set(auth)
      .send({ email, id: "song-01" })
      .expect(404);
    expect(res.body.status).toBe(false);
  });
});
