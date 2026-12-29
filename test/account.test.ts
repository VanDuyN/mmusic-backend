import request from "supertest";
import { describe, expect, it } from "vitest";
import { createTestApp, signUp } from "./helpers.js";

const account = { name: "Linh", email: "linh@example.com", password: "a long password" };
const next = "another long password";

async function setUp(overrides = {}) {
  const { app, db } = await createTestApp(overrides);
  const { auth, email } = await signUp(app, account);
  const login = (password: string) => request(app).post("/login").send({ email, password });
  const profile = (headers: Record<string, string>) =>
    request(app).post("/getDataUser").set(headers).send({ email });
  const change = (currentPassword: string, headers: Record<string, string> = auth) =>
    request(app)
      .post("/changePassword")
      .set(headers)
      .send({ email, currentPassword, newPassword: next });
  return { app, db, auth, email, login, profile, change };
}

const bearer = (token: string) => ({ Authorization: `Bearer ${token}` });

describe("logout", () => {
  it("ends this session and leaves other devices signed in", async () => {
    const { app, auth, login, profile } = await setUp();
    const phone = bearer((await login(account.password)).body.token);
    await request(app).post("/logout").set(auth).expect(200);
    await profile(auth).expect(401);
    await profile(phone).expect(200);
    await request(app).post("/logout").set(auth).expect(401);
  });
});

describe("changePassword", () => {
  it("replaces the password and signs other devices out", async () => {
    const { auth, login, profile, change } = await setUp();
    const phone = bearer((await login(account.password)).body.token);
    await change(account.password).expect(200);
    await profile(auth).expect(200);
    await profile(phone).expect(401);
    await login(account.password).expect(401);
    await login(next).expect(200);
  });

  it("asks for the current password", async () => {
    const { auth, login, profile, change } = await setUp();
    // Not 401: the app takes that as the end of the session.
    await change("a wrong password").expect(403);
    await profile(auth).expect(200);
    await login(account.password).expect(200);
  });

  it("lets only one of two simultaneous changes through", async () => {
    const { change } = await setUp();
    const answers = await Promise.all([change(account.password), change(account.password)]);
    expect(answers.map((res) => res.status).sort()).toEqual([200, 403]);
  });

  it("stops repeated guesses", async () => {
    const { change } = await setUp({ loginFailureLimit: 2 });
    await change("guess one").expect(403);
    await change("guess two").expect(403);
    await change(account.password).expect(429);
  });

  it("applies the rules for new passwords", async () => {
    const { app, auth, email } = await setUp();
    await request(app)
      .post("/changePassword")
      .set(auth)
      .send({ email, currentPassword: account.password, newPassword: "short" })
      .expect(400);
  });
});

describe("updateName", () => {
  it("changes the name that the profile shows", async () => {
    const { app, auth, email, profile } = await setUp();
    const res = await request(app)
      .post("/updateName")
      .set(auth)
      .send({ email, name: "  Linh Tran " })
      .expect(200);
    expect(res.body.data).toMatchObject({ name: "Linh Tran", email });
    expect((await profile(auth)).body).toEqual(res.body);
  });

  it("refuses an empty name and someone else's account", async () => {
    const { app, auth, email } = await setUp();
    const rename = (body: object) => request(app).post("/updateName").set(auth).send(body);
    await rename({ email, name: "  " }).expect(400);
    await rename({ email: "other@example.com", name: "Me" }).expect(403);
  });
});

it("drops a session once it has expired", async () => {
  const { db, auth, login, profile } = await setUp();
  await db.updateTable("sessions").set({ expires_at: 1 }).execute();
  await profile(auth).expect(401);
  await login(account.password).expect(200);
  expect(await db.selectFrom("sessions").selectAll().execute()).toHaveLength(1);
});
