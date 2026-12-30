import request from "supertest";
import { afterEach, describe, expect, it } from "vitest";
import { createApp } from "../src/app.js";
import { createLogger } from "../src/lib/logger.js";
import { createTestApp } from "./helpers.js";

describe("request log", () => {
  let lines: string[] = [];
  afterEach(() => {
    lines = [];
  });

  async function loggedApp() {
    const { config, db } = await createTestApp();
    const logger = createLogger({ logLevel: "info" }, { write: (line) => void lines.push(line) });
    return { app: createApp({ config, db, logger }), db };
  }

  it("writes one line per request, without tokens, passwords or query", async () => {
    const { app } = await loggedApp();
    const answer = await request(app)
      .post("/login?next=secret-query")
      .set("Authorization", "Bearer secret-token")
      .send({ email: "nobody@mmusic.test", password: "secret-password" })
      .expect(401);

    expect(lines).toHaveLength(1);
    expect(JSON.parse(lines[0] ?? "")).toMatchObject({
      req: { id: answer.headers["x-request-id"], method: "POST", path: "/login" },
      res: { status: 401 },
    });
    expect(lines[0]).not.toContain("secret");
    expect(lines[0]).not.toContain("nobody@");
  });

  it("leaves out the code of a shared playlist, however its address is written", async () => {
    const { app } = await loggedApp();
    for (const path of [
      "/s/playlists/secret-code",
      "/S/PlayLists/secret-code/",
      "/s/playlists/secret-code/more?code=secret-code",
      "//s/playlists/secret-code",
      "/s/playlists/%73ecret-code",
      "/s/playlists/secret-code%zz",
    ]) {
      lines = [];
      await request(app).get(path);
      expect(lines, path).toHaveLength(1);
      expect(lines[0], path).not.toContain("ecret-code");
      expect(JSON.parse(lines[0] ?? "").req.path).toMatch(/\/s\/playlists\/\[code\]$/i);
    }
    lines = [];
    await request(app).post("/getSharedPlaylist").send({ code: "secret-code" }).expect(404);
    expect(lines).toHaveLength(1);
    expect(lines[0]).not.toContain("secret-code");
  });

  it("keeps a harmless id from a proxy and replaces any other", async () => {
    const { app } = await loggedApp();
    const kept = await request(app).get("/nowhere").set("X-Request-Id", "proxy-1");
    expect(kept.headers["x-request-id"]).toBe("proxy-1");
    const replaced = await request(app).get("/nowhere").set("X-Request-Id", 'a" b');
    expect(replaced.headers["x-request-id"]).toMatch(/^[0-9a-f-]{36}$/);
  });

  it("logs the cause of a 500 once and does not send it", async () => {
    const { app, db } = await loggedApp();
    await db.destroy();
    const answer = await request(app).get("/getAllSong").expect(500);
    expect(answer.body).toEqual({ status: false, success: "Internal server error" });

    expect(lines).toHaveLength(1);
    const line = JSON.parse(lines[0] ?? "");
    expect(line).toMatchObject({ level: 50, req: { id: answer.headers["x-request-id"] } });
    expect(line.err.stack).toContain("catalog.repository");
  });

  it("logs a health check only when it fails", async () => {
    const { app, db } = await loggedApp();
    await request(app).get("/health").expect(200);
    expect(lines).toEqual([]);
    await db.destroy();
    await request(app).get("/health").expect(500);
    expect(lines).toHaveLength(1);
  });
});

describe("limit on the whole API", () => {
  it("stops a client that asks too often, but not its media or the health check", async () => {
    const { app } = await createTestApp({ apiLimit: 2 });
    await request(app).get("/getAllSong").expect(200);
    await request(app).get("/getAllSong").expect(200);
    const blocked = await request(app).get("/getAllSong").expect(429);
    expect(blocked.body.status).toBe(false);
    await request(app).get("/health").expect(200);
  });
});
