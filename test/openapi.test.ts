import request from "supertest";
import { describe, expect, it } from "vitest";
import { apiDocument, operations } from "../src/api-document.js";
import { errorSchema, type Operation } from "../src/lib/openapi.js";
import { createSeededApp, signUp } from "./helpers.js";

interface Layer {
  route?: { path: string; methods: Record<string, boolean> };
  handle?: { stack?: Layer[] };
}

function routesOf(stack: Layer[]): string[] {
  return stack.flatMap(({ route, handle }) =>
    route
      ? Object.keys(route.methods).map((method) => `${method} ${route.path}`)
      : routesOf(handle?.stack ?? []),
  );
}

describe("the API document", () => {
  it("has every route of the app and no other", async () => {
    const { app } = await createSeededApp();
    const documented = operations.map(({ method, path }) => `${method} ${path}`);
    const served = routesOf(app.router.stack as unknown as Layer[]);
    expect(served.filter((route) => route !== "get /openapi.json").sort()).toEqual(
      documented.sort(),
    );
  });

  it("describes what the server really answers", async () => {
    const { app } = await createSeededApp();
    const account = { name: "Linh", email: "linh@example.com", password: "a long password" };
    const { auth, email } = await signUp(app, account);
    const { body } = await request(app).get("/getAllSong");
    const song = body.success[0];
    const created = await request(app)
      .post("/createPlaylist")
      .set(auth)
      .send({ email, name: "Running" });
    const playlist = created.body.success;
    const samples: Record<string, object> = {
      "/register": { ...account, email: "new@example.com" },
      "/login": account,
      "/getDataUser": { email },
      "/updateName": { email, name: "Linh Tran" },
      "/changePassword": {
        email,
        currentPassword: account.password,
        newPassword: "another long password",
      },
      "/getArtistById": { id: song.idAtrist[0] },
      "/getSongByIdArtist": { id: song.idAtrist[0] },
      "/getSongByIdCategory": { id: song.idCastegory[0] },
      "/getSongByIds": { ids: [song._id] },
      "/countPlay": { id: "song-01" },
      "/getAllFavourite": { email },
      "/checkFavourite": { id: song._id, email },
      "/addFavourite": { id: song._id, email },
      "/deleteFavourite": { id: song._id, email },
      "/getAllPlaylist": { email },
      "/createPlaylist": { email, name: "Evening" },
      "/renamePlaylist": { email, id: playlist._id, name: "Morning" },
      "/addSongToPlaylist": { email, id: playlist._id, songId: song._id },
      "/moveSongInPlaylist": { email, id: playlist._id, songId: song._id, to: 0 },
      "/removeSongFromPlaylist": { email, id: playlist._id, songId: song._id },
      "/deletePlaylist": { email, id: playlist._id },
    };
    const leaving = { ...account, email: "leaving@example.com" };
    samples["/deleteAccount"] = leaving;
    const { auth: leavingAuth } = await signUp(app, leaving);
    const send = ({ method, path }: Operation) =>
      request(app)
        [method](path)
        .set(path === "/deleteAccount" ? leavingAuth : auth)
        .send(samples[path]);

    // Logging out ends the session the others need.
    const last = operations.filter(({ path }) => path === "/logout");
    for (const operation of [...operations.filter((o) => !last.includes(o)), ...last]) {
      const res = await send(operation).expect(operation.status ?? 200);
      // Compared as well as parsed: a field the schema leaves out is an error.
      expect(operation.response.parse(res.body), operation.path).toEqual(res.body);
    }
  });

  it("describes failures", async () => {
    const { app } = await createSeededApp();
    for (const { method, path, needsAuth, body } of operations) {
      if (!body) continue;
      const res = await request(app)[method](path).send({});
      expect(res.status, path).toBe(needsAuth ? 401 : 400);
      expect(errorSchema.parse(res.body)).toEqual(res.body);
      expect(apiDocument.paths[path]?.[method]).toHaveProperty(`responses.${res.status}`);
    }
  });

  it("is served as JSON and as a page", async () => {
    const { app } = await createSeededApp();
    const res = await request(app).get("/openapi.json").expect(200);
    expect(res.body).toEqual(JSON.parse(JSON.stringify(apiDocument)));

    const page = await request(app).get("/docs/").expect(200);
    expect(page.text).toContain("swagger-ui");
    expect(page.headers["content-security-policy"]).not.toContain("upgrade-insecure-requests");
  });
});
