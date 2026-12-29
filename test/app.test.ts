import { mkdirSync, mkdtempSync, symlinkSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import request from "supertest";
import { describe, expect, it } from "vitest";
import { loadConfig } from "../src/config.js";
import { createSeededApp, createTestApp } from "./helpers.js";

describe("app", () => {
  it("answers the health check", async () => {
    const { app } = await createTestApp();
    await request(app).get("/health").expect(200, { status: true });
  });

  it("returns JSON for unknown routes and malformed bodies", async () => {
    const { app } = await createTestApp();
    const missing = await request(app).get("/nope").expect(404);
    expect(missing.body.status).toBe(false);

    const broken = await request(app)
      .post("/health")
      .set("Content-Type", "application/json")
      .send("{oops")
      .expect(400);
    expect(broken.body.success).toBe("Request body is not valid JSON");
  });

  it("compresses lists but not the media", async () => {
    const { app } = await createSeededApp();
    const accept = { "Accept-Encoding": "gzip" };
    const list = await request(app).get("/getAllSong").set(accept).expect(200);
    expect(list.headers["content-encoding"]).toBe("gzip");
    expect(list.body.success.length).toBeGreaterThan(0);

    const plain = await request(app).get("/getAllSong").set("Accept-Encoding", "identity");
    expect(plain.headers["content-encoding"]).toBeUndefined();
    expect(plain.body).toEqual(list.body);

    const part = { ...accept, Range: "bytes=0-99" };
    const song = await request(app).get("/audio/song-01.mp3").set(part).expect(206);
    expect(song.headers["content-encoding"]).toBeUndefined();
    expect(song.headers["content-length"]).toBe("100");
  });

  it("counts malformed bodies and the documentation as requests", async () => {
    const { app } = await createTestApp({ apiLimit: 2 });
    await request(app).post("/login").type("json").send("{oops").expect(400);
    await request(app).get("/openapi.json").expect(200);
    await request(app).get("/openapi.json").expect(429);
    await request(app).get("/health").expect(200);
  });
});

describe("config", () => {
  it("refuses to start in production without a secret", async () => {
    expect(() => loadConfig({ NODE_ENV: "production" })).toThrow(/JWT_SECRET/);
  });

  it("treats blank values as unset", async () => {
    expect(loadConfig({ PORT: "", JWT_SECRET: "" }).port).toBe(3000);
  });

  it("rejects values it cannot use", async () => {
    expect(() => loadConfig({ JWT_EXPIRES_IN: "soon" })).toThrow(/JWT_EXPIRES_IN|7d/);
    expect(() => loadConfig({ JWT_EXPIRES_IN: "0d" })).toThrow(/JWT_EXPIRES_IN|7d/);
    expect(() => loadConfig({ MEDIA_PATH: "/no/such/folder" })).toThrow(/no such folder/);
  });

  it("refuses a database that anyone could download", async () => {
    const folder = mkdtempSync(join(tmpdir(), "mmusic-"));
    const link = join(folder, "link");
    mkdirSync(join(folder, "media", "deep"), { recursive: true });
    symlinkSync(join(folder, "media"), link);
    const media = join(folder, "media");
    const load =
      (DATABASE_PATH: string, MEDIA_PATH = "") =>
      () =>
        loadConfig({ DATABASE_PATH, MEDIA_PATH });

    expect(load("public/music.db")).toThrow(/public/);
    expect(load("public/music.db", media)).toThrow(/public/);
    expect(load("data/music.db", ".")).toThrow(/public/);
    expect(load(join(media, "music.db"), media)).toThrow(/public/);
    expect(load(join(media, "deep", "new", "music.db"), media)).toThrow(/public/);
    expect(load(join(link, "music.db"), media)).toThrow(/public/);
    expect(load(join(media, "music.db"), link)).toThrow(/public/);

    expect(load(join(folder, "music.db"), media)).not.toThrow();
    expect(load(join(folder, "media-2", "music.db"), media)).not.toThrow();
  });
});
