import { existsSync } from "node:fs";
import { join } from "node:path";
import { sql } from "kysely";
import request from "supertest";
import { describe, expect, it } from "vitest";
import { hasCatalog, seed } from "../src/seed/seed.js";
import { createTestApp } from "./helpers.js";

const demoAccount = { email: "demo@example.com", password: "a demo password" };

describe("seed", () => {
  it("loads a catalogue whose media files all exist", async () => {
    const { db, config } = await createTestApp();
    expect(await hasCatalog(db)).toBe(false);
    await seed(db, { demoAccount: null });
    expect(await hasCatalog(db)).toBe(true);

    const { rows: files } = await sql<{ path: string }>`
      SELECT audio AS path FROM songs UNION SELECT image FROM songs UNION
      SELECT image FROM albums UNION SELECT image FROM artists UNION
      SELECT image FROM categories`.execute(db);
    expect(files.length).toBeGreaterThan(0);
    const missing = files.filter(({ path }) => !existsSync(join(config.mediaPath, path)));
    expect(missing).toEqual([]);
  });

  it("can run twice without duplicating anything", async () => {
    const { db } = await createTestApp();
    const count = async () => {
      const { rows } = await sql`
        SELECT (SELECT count(*) FROM songs) AS songs,
               (SELECT count(*) FROM album_songs) AS albumSongs,
               (SELECT count(*) FROM song_artists) AS songArtists,
               (SELECT count(*) FROM users) AS users`.execute(db);
      return rows[0];
    };
    await seed(db, { demoAccount });
    const first = await count();
    await seed(db, { demoAccount });
    expect(await count()).toEqual(first);
  });

  it("creates a demo account that can sign in", async () => {
    const { app, db } = await createTestApp();
    await seed(db, { demoAccount });
    await request(app).post("/login").send(demoAccount).expect(200);
  });
});

describe("media files", () => {
  it("keeps serving the avatar of new accounts with another media folder", async () => {
    const { app } = await createTestApp({ mediaPath: import.meta.dirname });
    await request(app).get("/images/avatar-default.png").expect(200);
    await request(app).get("/seed.test.ts").expect(200);
  });

  it("answers a wrong range as JSON that is not cached", async () => {
    const { app } = await createTestApp();
    const res = await request(app)
      .get("/audio/song-01.mp3")
      .set("Range", "bytes=999999999-")
      .expect(416)
      .expect("Content-Type", /json/);
    expect(res.body.status).toBe(false);
    expect(res.headers).not.toHaveProperty("cache-control");
  });

  it("serves covers and the default avatar", async () => {
    const { app } = await createTestApp();
    const res = await request(app).get("/images/avatar-default.png").expect(200);
    expect(res.headers["content-type"]).toBe("image/png");
  });

  it("answers Range requests, so the player can seek", async () => {
    const { app } = await createTestApp();
    const res = await request(app).get("/audio/song-01.mp3").set("Range", "bytes=100-199");
    expect(res.status).toBe(206);
    expect(res.headers["content-type"]).toBe("audio/mpeg");
    expect(res.headers["content-length"]).toBe("100");
  });

  it("does not serve files outside the media folder", async () => {
    const { app } = await createTestApp();
    await request(app).get("/..%2fpackage.json").expect(404);
    await request(app).get("/images").expect(404);
  });
});
