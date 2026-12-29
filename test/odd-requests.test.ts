import request from "supertest";
import { describe, expect, it } from "vitest";
import { z } from "zod";
import { operations } from "../src/api-document.js";
import { errorSchema, type Operation } from "../src/lib/openapi.js";
import { createSeededApp, signUp } from "./helpers.js";

/** Values an app could send where the server expects something else. */
const odd: unknown[] = [
  null,
  true,
  -1,
  1.5,
  1e308,
  "",
  " ",
  "a\u0000b",
  "\ud800",
  "' OR 1=1 --",
  "%",
  "x".repeat(20_000),
  [],
  [null, 1, {}, []],
  {},
  { $gt: "" },
  // As text: written as an object, this would set the prototype instead.
  JSON.parse('{"__proto__": {"admin": true}}'),
];

const posts = operations.filter(({ method }) => method === "post");
const noLimits = { apiLimit: 1e6, loginFailureLimit: 1e6, registerLimit: 1e6 };

/** Every answer has the documented shape, and none is a failure of the server. */
function check(answer: request.Response, { response }: Operation, sent: string) {
  expect(answer.status, sent).toBeLessThan(500);
  const shape = answer.status < 400 ? response : errorSchema;
  expect(shape.safeParse(answer.body).error, sent).toBeUndefined();
}

describe("requests nobody planned for", () => {
  it.each(posts)("$path answers them as documented", async (operation) => {
    const { app, db } = await createSeededApp(noLimits);
    const { auth, email } = await signUp(app);
    const song = (await db.selectFrom("songs").select("id").executeTakeFirstOrThrow()).id;
    const good = {
      ...{ id: song, ids: [song], email, name: "Linh", password: "a long password" },
      ...{ currentPassword: "a long password", newPassword: "another password" },
      ...{ songId: song, to: 0 },
    };
    const known = operation.body instanceof z.ZodObject ? Object.keys(operation.body.shape) : [];
    const bodies = [
      ...odd.filter((value) => typeof value === "object" && value !== null),
      ...["email", ...known].flatMap((field) => odd.map((value) => ({ ...good, [field]: value }))),
    ];
    for (const body of bodies) {
      const answer = await request(app)
        .post(operation.path)
        .set(auth)
        .send(body as object);
      check(answer, operation, JSON.stringify(body).slice(0, 200));
    }
    await db.destroy();
  });

  it.each(odd.map((value) => [String(JSON.stringify(value)).slice(0, 30), value]))(
    "getAllSong answers %s in its query",
    async (_, value) => {
      const songs = operations.find(({ path }) => path === "/getAllSong") as Operation;
      const { app, db } = await createSeededApp(noLimits);
      for (const key of ["limit", "offset", "q"]) {
        const text = typeof value === "string" ? value.slice(0, 2000) : JSON.stringify(value);
        for (const name of [key, `${key}[]`, `${key}[a]`]) {
          const url = `/getAllSong?${name}=${encodeURIComponent(text.toWellFormed())}`;
          const answer = await request(app).get(url);
          check(answer, songs, url);
        }
      }
      await db.destroy();
    },
  );
});
