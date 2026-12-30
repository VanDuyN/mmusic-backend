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
  const created = await post("/createPlaylist", { name: "Running" }).expect(201);
  const id: string = created.body.success._id;
  for (const songId of ["song-02", "song-01"]) {
    await post("/addSongToPlaylist", { id, songId }).expect(200);
  }
  const share = async () =>
    (await post("/sharePlaylist", { id }).expect(200)).body.success.shareCode as string;
  /** Without a token, as somebody who only has the link. */
  const open = (code: string) => request(app).post("/getSharedPlaylist").send({ code });
  return { app, db, post, id, share, open };
}

describe("shared playlists", () => {
  it("open for whoever has the code, without saying whose they are", async () => {
    const { share, open } = await setup();
    const res = await open(await share()).expect(200);
    expect(res.body).toEqual({
      status: true,
      success: { name: "Running", songs: ["song-02", "song-01"] },
    });
  });

  it("follow the changes of the owner and leave out hidden songs", async () => {
    const { db, post, id, share, open } = await setup();
    const code = await share();
    await post("/renamePlaylist", { id, name: "Walking" }).expect(200);
    await post("/addSongToPlaylist", { id, songId: "song-03" }).expect(200);
    await db.updateTable("songs").set({ hidden: 1 }).where("id", "=", "song-01").execute();
    const res = await open(code).expect(200);
    expect(res.body.success).toEqual({ name: "Walking", songs: ["song-02", "song-03"] });
  });

  it("keep their code when shared again, and show it to the owner", async () => {
    const { post, share } = await setup();
    const code = await share();
    expect(code).toMatch(/^[\w-]{16}$/);
    expect(await share()).toBe(code);
    const all = await post("/getAllPlaylist").expect(200);
    expect(all.body.success[0].shareCode).toBe(code);
  });

  it("close for good when the owner stops sharing or deletes them", async () => {
    const { post, id, share, open } = await setup();
    const first = await share();
    for (let i = 0; i < 2; i++) {
      const stopped = await post("/stopSharingPlaylist", { id }).expect(200);
      expect(stopped.body.success.shareCode).toBeNull();
    }
    await open(first).expect(404);
    const second = await share();
    expect(second).not.toBe(first);
    await open(first).expect(404);
    await open(second).expect(200);
    await post("/deletePlaylist", { id }).expect(200);
    await open(second).expect(404);
  });

  it("are shared and closed by their owner only", async () => {
    const { app, id, share, open } = await setup();
    const other = await signUp(app, {
      name: "Minh",
      email: "minh@example.com",
      password: "a long password",
    });
    const code = await share();
    for (const path of ["/sharePlaylist", "/stopSharingPlaylist"]) {
      await request(app).post(path).set(other.auth).send({ email: other.email, id }).expect(404);
      await request(app).post(path).send({ email: other.email, id }).expect(401);
    }
    await open(code).expect(200);
  });

  it("are closed while their owner is locked, and open again afterwards", async () => {
    const { app, db, share, open } = await setup();
    const code = await share();
    const lock = (locked: 0 | 1) => db.updateTable("users").set({ locked }).execute();
    await lock(1);
    await open(code).expect(404);
    const page = await request(app).get(`/s/playlists/${code}`).expect(404);
    expect(page.text).not.toContain("Running");
    await lock(0);
    await open(code).expect(200);
    await request(app).get(`/s/playlists/${code}`).expect(200);
  });

  it("do not open with their id", async () => {
    const { id, share, open } = await setup();
    await share();
    await open(id).expect(404);
  });
});

describe("the page behind a link", () => {
  it("names the song and its artist, and opens the app", async () => {
    const { app } = await setup();
    const { body } = await request(app)
      .post("/getSongByIds")
      .send({ ids: ["song-01"] });
    const res = await request(app).get("/s/songs/song-01").expect(200);
    expect(res.headers["content-type"]).toMatch(/^text\/html/);
    expect(res.text).toContain(body.success[0].name);
    expect(res.text).toContain('href="mmusic://open/songs/song-01"');
    expect(res.text).toContain('<html lang="vi">');
  });

  it("speaks the language of the browser", async () => {
    const { app, share } = await setup();
    const res = await request(app)
      .get(`/s/playlists/${await share()}`)
      .set("Accept-Language", "en-GB,en;q=0.9")
      .expect(200);
    expect(res.text).toContain('<html lang="en">');
    expect(res.text).toContain("2 songs");
  });

  it("shows a name as text, whatever is in it", async () => {
    const { app, post, id, share } = await setup();
    const name = `<img src=x onerror="alert('1')">&`;
    await post("/renamePlaylist", { id, name }).expect(200);
    const res = await request(app)
      .get(`/s/playlists/${await share()}`)
      .expect(200);
    expect(res.text).not.toContain("<img");
    expect(res.text).toContain("&lt;img src=x onerror=&quot;alert(&#39;1&#39;)&quot;&gt;&amp;");
  });

  it("says so when the link no longer works", async () => {
    const { app, db, post, id, share } = await setup();
    const code = await share();
    await post("/stopSharingPlaylist", { id }).expect(200);
    await db.updateTable("songs").set({ hidden: 1 }).where("id", "=", "song-01").execute();
    for (const path of [`/s/playlists/${code}`, "/s/songs/song-01", "/s/songs/%3Cb%3E"]) {
      const res = await request(app).get(path).expect(404);
      expect(res.headers["content-type"]).toMatch(/^text\/html/);
      expect(res.text).not.toContain("mmusic://");
    }
  });
});
