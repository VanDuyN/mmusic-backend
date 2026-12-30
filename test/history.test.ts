import request from "supertest";
import { describe, expect, it } from "vitest";
import { createSeededApp, signUp } from "./helpers.js";

type Entry = [song: string, playedAt: number];

async function setup() {
  const { app, db } = await createSeededApp();
  const { auth, email } = await signUp(app);
  /** What one of the user's devices sends, and what it gets back. */
  const sync = async (entries: Entry[] = [], clearedAt?: number) => {
    const { body } = await request(app)
      .post("/syncHistory")
      .set(auth)
      .send({ email, clearedAt, entries: entries.map(([id, playedAt]) => ({ id, playedAt })) })
      .expect(200);
    const { entries: all, clearedAt: cleared } = body.success;
    return {
      clearedAt: cleared as number,
      entries: all.map((entry: { id: string; playedAt: number }) => [entry.id, entry.playedAt]),
    };
  };
  return { app, db, auth, email, sync };
}

describe("the history", () => {
  it("is that of all devices, the latest song first", async () => {
    const { sync } = await setup();
    await sync([["song-01", 100]]);
    await sync([
      ["song-03", 50],
      ["song-02", 200],
    ]);
    expect(await sync()).toEqual({
      clearedAt: 0,
      entries: [
        ["song-02", 200],
        ["song-01", 100],
        ["song-03", 50],
      ],
    });
  });

  it("has a song once, with the latest time, whichever device reports last", async () => {
    const { sync } = await setup();
    await sync([["song-01", 300]]);
    const late: Entry[] = [
      ["song-01", 100],
      ["song-02", 200],
      ["song-02", 150],
    ];
    const once = await sync(late);
    expect(once.entries).toEqual([
      ["song-01", 300],
      ["song-02", 200],
    ]);
    expect(await sync(late)).toEqual(once);
  });

  it("stays cleared when a device that was offline reports older songs", async () => {
    const { sync } = await setup();
    await sync([["song-01", 100]]);
    expect(await sync([], 200)).toEqual({ clearedAt: 200, entries: [] });
    const offline: Entry[] = [
      ["song-01", 100],
      ["song-02", 200],
      ["song-03", 201],
    ];
    expect(await sync(offline, 150)).toEqual({ clearedAt: 200, entries: [["song-03", 201]] });
  });

  it("does not believe a clock that is ahead", async () => {
    const { sync } = await setup();
    const future = Date.now() + 1e9;
    const { entries, clearedAt } = await sync([["song-01", future]], future);
    expect(entries).toEqual([]);
    expect(clearedAt).toBeLessThanOrEqual(Date.now());
    const later = await sync([["song-01", future]]);
    // Within the millisecond of the clearing it still counts as cleared.
    for (const [, playedAt] of later.entries) expect(playedAt).toBeLessThanOrEqual(Date.now());
  });

  it("keeps the 50 latest songs", async () => {
    const { db, sync } = await setup();
    const ids = Array.from({ length: 60 }, (_, i) => `extra-${i}`);
    for (const id of ids) {
      await db.insertInto("songs").values({ id, name: id, audio: "", image: "" }).execute();
    }
    const played = ids.map((id, i): Entry => [id, i + 1]);
    await sync(played.slice(0, 50));
    const { entries } = await sync(played.slice(20));
    expect(entries).toEqual(played.slice(10).reverse());
    const { rows } = await db
      .selectFrom("history")
      .select((eb) => eb.fn.countAll<number>().as("rows"))
      .executeTakeFirstOrThrow();
    expect(rows).toBe(50);
  });

  it("skips unknown songs, and leaves hidden ones out while they are hidden", async () => {
    const { db, sync } = await setup();
    const { entries } = await sync([
      ["no-such-song", 300],
      ["song-01", 200],
      ["song-02", 100],
    ]);
    expect(entries).toEqual([
      ["song-01", 200],
      ["song-02", 100],
    ]);
    const hide = (hidden: number) =>
      db.updateTable("songs").set({ hidden }).where("id", "=", "song-01").execute();
    await hide(1);
    expect((await sync()).entries).toEqual([["song-02", 100]]);
    await hide(0);
    expect((await sync()).entries).toEqual(entries);
  });

  it("belongs to one account, and goes with it", async () => {
    const { app, db, auth, email, sync } = await setup();
    await sync([["song-01", 100]]);
    const other = { name: "An", email: "an@example.com", password: "a long password" };
    const { auth: otherAuth } = await signUp(app, other);
    const post = (as: { Authorization?: string }, sent: object) =>
      request(app)
        .post("/syncHistory")
        .set(as)
        .send({ entries: [], ...sent });
    const own = await post(otherAuth, { email: other.email }).expect(200);
    expect(own.body.success.entries).toEqual([]);
    await post(otherAuth, { email }).expect(403);
    await post({}, { email }).expect(401);

    await request(app)
      .post("/deleteAccount")
      .set(auth)
      .send({ email, password: "a long password" })
      .expect(200);
    expect(await db.selectFrom("history").selectAll().execute()).toEqual([]);
  });

  it("refuses what cannot be a time, and more songs than it keeps", async () => {
    const { app, auth, email } = await setup();
    const entry = { id: "song-01", playedAt: 1 };
    for (const sent of [
      { entries: [{ ...entry, playedAt: 0 }] },
      { entries: [{ ...entry, playedAt: 1.5 }] },
      { entries: [{ id: "song-01" }] },
      { entries: Array(51).fill(entry) },
      { entries: [entry], clearedAt: -1 },
      {},
    ]) {
      await request(app)
        .post("/syncHistory")
        .set(auth)
        .send({ email, ...sent })
        .expect(400);
    }
  });
});
