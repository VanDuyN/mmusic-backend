import type { Express } from "express";
import request from "supertest";
import { createApp } from "../src/app.js";
import { type Config, loadConfig } from "../src/config.js";
import { openDatabase } from "../src/db/database.js";
import { seed } from "../src/seed/seed.js";

/** A fresh app on an in-memory database, so tests never share state. */
export async function createTestApp(overrides: Partial<Config> = {}) {
  const config: Config = { ...loadConfig({ NODE_ENV: "test" }), ...overrides };
  const db = await openDatabase(":memory:");
  return { app: createApp({ config, db }), config, db };
}

/** Same, with the demo catalogue loaded. */
export async function createSeededApp(overrides: Partial<Config> = {}) {
  const context = await createTestApp(overrides);
  await seed(context.db, { demoAccount: null });
  return context;
}

export async function signUp(
  app: Express,
  account = { name: "Linh", email: "linh@example.com", password: "a long password" },
) {
  await request(app).post("/register").send(account).expect(201);
  const { email, password } = account;
  const res = await request(app).post("/login").send({ email, password }).expect(200);
  const token: string = res.body.token;
  return { token, email, auth: { Authorization: `Bearer ${token}` } };
}
