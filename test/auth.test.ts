import jwt from "jsonwebtoken";
import request from "supertest";
import { describe, expect, it } from "vitest";
import { createTestApp, signUp } from "./helpers.js";

const account = { name: "Linh", email: "linh@example.com", password: "a long password" };

describe("register", () => {
  it("creates an account and stores a hash, not the password", async () => {
    const { app, db } = await createTestApp();
    await request(app).post("/register").send(account).expect(201, { status: true });

    const row = await db.selectFrom("users").select("password_hash").executeTakeFirstOrThrow();
    expect(row.password_hash).toMatch(/^[0-9a-f]{32}:[0-9a-f]{64}$/);
  });

  it("rejects an email that is taken, whatever its case", async () => {
    const { app } = await createTestApp();
    await request(app).post("/register").send(account).expect(201);
    const again = await request(app)
      .post("/register")
      .send({ ...account, email: "LINH@example.com" })
      .expect(409);
    expect(again.body.status).toBe(false);
  });

  it.each([
    ["a missing name", { ...account, name: " " }, "name"],
    ["a malformed email", { ...account, email: "linh" }, "email"],
    ["a short password", { ...account, password: "1234567" }, "password"],
  ])("rejects %s", async (_label, body, field) => {
    const { app } = await createTestApp();
    const res = await request(app).post("/register").send(body).expect(400);
    expect(res.body.errors[0].field).toBe(field);
  });

  it("limits sign-ups per address, counting the successful ones", async () => {
    const { app } = await createTestApp({ registerLimit: 3 });
    const register = (i: number) =>
      request(app)
        .post("/register")
        .send({ ...account, email: `linh${i}@example.com` });
    for (let i = 0; i < 3; i++) await register(i).expect(201);
    const blocked = await register(3).expect(429);
    expect(blocked.body.status).toBe(false);

    // Signing in has its own allowance.
    const { password } = account;
    await request(app).post("/login").send({ email: "linh0@example.com", password }).expect(200);
  });

  it("does not let X-Forwarded-For dodge the limit", async () => {
    const { app } = await createTestApp({ registerLimit: 1 });
    await request(app).post("/register").send(account).expect(201);
    await request(app)
      .post("/register")
      .set("X-Forwarded-For", "203.0.113.7")
      .send({ ...account, email: "other@example.com" })
      .expect(429);
  });

  it("rejects a request without a body", async () => {
    const { app } = await createTestApp();
    await request(app).post("/register").expect(400);
  });
});

describe("login", () => {
  it("returns a token that carries the email", async () => {
    const { app } = await createTestApp();
    const { token } = await signUp(app, account);
    expect(jwt.decode(token)).toMatchObject({ email: account.email });
  });

  it("gives the same answer for a wrong password and an unknown email", async () => {
    const { app } = await createTestApp();
    await request(app).post("/register").send(account);
    const wrong = await request(app)
      .post("/login")
      .send({ email: account.email, password: "not this one" })
      .expect(401);
    const unknown = await request(app)
      .post("/login")
      .send({ email: "nobody@example.com", password: "not this one" })
      .expect(401);
    expect(wrong.body).toEqual(unknown.body);
    expect(wrong.body.status).toBe(false);
  });

  it("stops repeated failures", async () => {
    const { app } = await createTestApp({ loginFailureLimit: 3 });
    const attempt = () =>
      request(app).post("/login").send({ email: account.email, password: "guess" });
    for (let i = 0; i < 3; i++) await attempt().expect(401);
    const blocked = await attempt().expect(429);
    expect(blocked.body.status).toBe(false);
  });
});

describe("login limit", () => {
  it("does not count successful sign-ins", async () => {
    const { app } = await createTestApp({ loginFailureLimit: 2 });
    await signUp(app, account);
    const { email, password } = account;
    for (let i = 0; i < 4; i++) {
      await request(app).post("/login").send({ email, password }).expect(200);
    }
  });
});

describe("getDataUser", () => {
  it("returns the profile without the password hash", async () => {
    const { app } = await createTestApp();
    const { auth } = await signUp(app, account);
    const res = await request(app)
      .post("/getDataUser")
      .set(auth)
      .send({ email: account.email })
      .expect(200);
    expect(res.body.data).toEqual({
      _id: expect.any(String),
      name: "Linh",
      email: account.email,
      image: expect.any(String),
    });
  });

  it("requires a valid, unexpired token", async () => {
    const { app, config } = await createTestApp();
    await signUp(app, account);
    const post = () => request(app).post("/getDataUser").send({ email: account.email });
    await post().expect(401);
    await post().set("Authorization", "Bearer nonsense").expect(401);

    const forged = jwt.sign({ email: account.email }, "x".repeat(32), { subject: "1" });
    await post().set("Authorization", `Bearer ${forged}`).expect(401);

    const expired = jwt.sign({ email: account.email }, config.jwtSecret, {
      subject: "1",
      expiresIn: -10,
    });
    await post().set("Authorization", `Bearer ${expired}`).expect(401);
  });

  it("rejects a token whose account no longer exists", async () => {
    const { app, db } = await createTestApp();
    const { auth } = await signUp(app, account);
    await db.deleteFrom("users").execute();
    await request(app).post("/getDataUser").set(auth).send({ email: account.email }).expect(401);
  });

  it("does not hand out someone else's profile", async () => {
    const { app } = await createTestApp();
    await signUp(app, account);
    const other = await signUp(app, { ...account, email: "other@example.com" });
    await request(app)
      .post("/getDataUser")
      .set(other.auth)
      .send({ email: account.email })
      .expect(403);
  });
});
