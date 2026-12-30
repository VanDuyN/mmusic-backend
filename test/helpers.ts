import { mkdtempSync, rmSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import type { Express } from "express";
import request from "supertest";
import { onTestFinished } from "vitest";
import { createApp } from "../src/app.js";
import { type Config, loadConfig } from "../src/config.js";
import { type Database, openDatabase } from "../src/db/database.js";
import { hashPassword } from "../src/modules/auth/passwords.js";
import { UsersRepository } from "../src/modules/auth/users.repository.js";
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
  return signIn(app, account);
}

async function signIn(app: Express, { email, password }: { email: string; password: string }) {
  const res = await request(app).post("/login").send({ email, password }).expect(200);
  const token: string = res.body.token;
  return { token, email, auth: { Authorization: `Bearer ${token}` } };
}

const administrator = { name: "Admin", email: "admin@example.com", password: "a long password" };

export async function signUpAdmin(app: Express, db: Database) {
  const { name, email, password } = administrator;
  const passwordHash = await hashPassword(password);
  await new UsersRepository(db).makeAdmin({ name, email, passwordHash });
  return signIn(app, { email, password });
}

/** A folder that is gone after the test. */
export function temporaryFolder(): string {
  const folder = mkdtempSync(join(tmpdir(), "mmusic-test-"));
  onTestFinished(() => rmSync(folder, { recursive: true, force: true }));
  return folder;
}

/** The smallest bodies that pass for a file of their type. */
export const files = {
  png: Buffer.from("\x89PNG\r\n\x1a\n and a picture", "latin1"),
  mp3: Buffer.from("ID3 and some sound", "latin1"),
};
