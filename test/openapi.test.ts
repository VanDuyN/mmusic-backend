import request from "supertest";
import { describe, expect, it } from "vitest";
import { apiDocument, operations } from "../src/api-document.js";
import { documentedPath, errorSchema, type Operation } from "../src/lib/openapi.js";
import { createSeededApp, files, signUp, signUpAdmin, temporaryFolder } from "./helpers.js";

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
    // The document itself and the pages behind shared links are not the API.
    const isApi = (route: string) => !/^get \/(openapi\.json$|s\/)/.test(route);
    expect(served.filter(isApi).sort()).toEqual(documented.sort());
  });

  it("describes what the server really answers", async () => {
    const { app, db } = await createSeededApp({ mediaPath: temporaryFolder() });
    const { auth: adminAuth } = await signUpAdmin(app, db);
    const account = { name: "Linh", email: "linh@example.com", password: "a long password" };
    const { auth, email } = await signUp(app, account);
    const { body } = await request(app).get("/getAllSong");
    const song = body.success[0];
    const created = await request(app)
      .post("/createPlaylist")
      .set(auth)
      .send({ email, name: "Running" });
    const playlist = created.body.success;
    const other = await request(app)
      .post("/createPlaylist")
      .set(auth)
      .send({ email, name: "Other" });
    const shared = await request(app)
      .post("/sharePlaylist")
      .set(auth)
      .send({ email, id: playlist._id });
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
      "/syncHistory": { email, entries: [{ id: song._id, playedAt: 1 }] },
      "/getSuggestedSongs": { email, limit: 5 },
      "/getAllPlaylist": { email },
      "/createPlaylist": { email, name: "Evening" },
      "/renamePlaylist": { email, id: playlist._id, name: "Morning" },
      "/addSongToPlaylist": { email, id: playlist._id, songId: song._id },
      "/moveSongInPlaylist": { email, id: playlist._id, songId: song._id, to: 0 },
      "/removeSongFromPlaylist": { email, id: playlist._id, songId: song._id },
      "/sharePlaylist": { email, id: playlist._id },
      // After stopping, the code would be gone.
      "/stopSharingPlaylist": { email, id: other.body.success._id },
      "/getSharedPlaylist": { code: shared.body.success.shareCode },
      "/deletePlaylist": { email, id: playlist._id },
    };
    const leaving = { ...account, email: "leaving@example.com" };
    samples["/deleteAccount"] = leaving;
    const { auth: leavingAuth } = await signUp(app, leaving);
    const described = { name: "New" };
    const adminSamples: Record<string, object> = {
      "/admin/artists": described,
      "/admin/categories": described,
      "/admin/songs": { name: "New", audio: "audio/song-01.mp3", artistIds: ["artist-may-ha"] },
      "/admin/albums": { name: "New", artistId: "artist-may-ha", songIds: ["song-01"] },
    };
    const newIds: Record<string, string> = {};
    for (const [path, sample] of Object.entries(adminSamples)) {
      const answer = await request(app).post(path).set(adminAuth).send(sample).expect(201);
      newIds[path] = answer.body.data.id;
    }
    const linh = await request(app).get("/admin/users").query({ q: "linh@" }).set(adminAuth);
    newIds["/admin/users"] = linh.body.data[0].id;
    const sendAsAdmin = ({ method, path, file }: Operation) => {
      const [kind = path] = path.split("/:");
      const url = path.replace(":id", newIds[kind] ?? "");
      const test = request(app)[method](url).set(adminAuth);
      if (file) return test.type("bin").send(path.endsWith("image") ? files.png : files.mp3);
      if (method === "patch") return test.send({ hidden: true });
      return method === "get" ? test : test.send(adminSamples[kind]);
    };
    const send = (operation: Operation) => {
      const { method, path } = operation;
      if (operation.needsAdmin) return sendAsAdmin(operation);
      return request(app)
        [method](path)
        .set(path === "/deleteAccount" ? leavingAuth : auth)
        .send(samples[path]);
    };

    // Logging out ends the session the others need.
    const endsSession = ["/logout", "/admin/users/:id/lock"];
    const last = operations.filter(({ path }) => endsSession.includes(path));
    for (const operation of [...operations.filter((o) => !last.includes(o)), ...last]) {
      const res = await send(operation).expect(operation.status ?? 200);
      // Compared as well as parsed: a field the schema leaves out is an error.
      expect(operation.response.parse(res.body), operation.path).toEqual(res.body);
    }
  });

  it("describes failures", async () => {
    const { app } = await createSeededApp();
    for (const { method, path, needsAuth, needsAdmin, body } of operations) {
      if (!body) continue;
      const res = await request(app)[method](path).send({});
      expect(res.status, path).toBe(needsAuth || needsAdmin ? 401 : 400);
      expect(errorSchema.parse(res.body)).toEqual(res.body);
      expect(apiDocument.paths[documentedPath(path)]?.[method]).toHaveProperty(
        `responses.${res.status}`,
      );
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
