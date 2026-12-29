import jwt from "jsonwebtoken";
import request from "supertest";
import { describe, expect, it } from "vitest";
import { createTestApp, signUp } from "./helpers.js";

const account = { name: "Linh", email: "linh@example.com", password: "a long password" };

describe("register", () => {
  it("creates an account and stores a hash, not the password", async () => {
    const { app, db } = createTestApp();
    await request(app).post("/register").send(account).expect(201, { status: true });

    const row = db.prepare("SELECT password_hash AS hash FROM users").get() as { hash: string };
    expect(row.hash).toMatch(/^[0-9a-f]{32}:[0-9a-f]{64}$/);
  });

  it("rejects an email that is taken, whatever its case", async () => {
    const { app } = createTestApp();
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
    const { app } = createTestApp();
    const res = await request(app).post("/register").send(body).expect(400);
    expect(res.body.errors[0].field).toBe(field);
  });

  it("rejects a request without a body", async () => {
    const { app } = createTestApp();
    await request(app).post("/register").expect(400);
  });
});

describe("login", () => {
  it("returns a token that carries the email", async () => {
    const { app } = createTestApp();
    const { token } = await signUp(app, account);
    expect(jwt.decode(token)).toMatchObject({ email: account.email });
  });

  it("gives the same answer for a wrong password and an unknown email", async () => {
    const { app } = createTestApp();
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
    const { app } = createTestApp({ authAttemptLimit: 3 });
    const attempt = () =>
      request(app).post("/login").send({ email: account.email, password: "guess" });
    for (let i = 0; i < 3; i++) await attempt().expect(401);
    const blocked = await attempt().expect(429);
    expect(blocked.body.status).toBe(false);
  });
});

describe("getDataUser", () => {
  it("returns the profile without the password hash", async () => {
    const { app } = createTestApp();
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
    const { app, config } = createTestApp();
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
    const { app, db } = createTestApp();
    const { auth } = await signUp(app, account);
    db.exec("DELETE FROM users");
    await request(app).post("/getDataUser").set(auth).send({ email: account.email }).expect(401);
  });

  it("does not hand out someone else's profile", async () => {
    const { app } = createTestApp();
    await signUp(app, account);
    const other = await signUp(app, { ...account, email: "other@example.com" });
    await request(app)
      .post("/getDataUser")
      .set(other.auth)
      .send({ email: account.email })
      .expect(403);
  });
});
