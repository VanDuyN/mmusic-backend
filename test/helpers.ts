import { createApp } from "../src/app.js";
import { type Config, loadConfig } from "../src/config.js";
import { openDatabase } from "../src/db/database.js";

/** A fresh app on an in-memory database, so tests never share state. */
export function createTestApp(overrides: Partial<Config> = {}) {
  const config: Config = { ...loadConfig({ NODE_ENV: "test" }), ...overrides };
  const db = openDatabase(":memory:");
  return { app: createApp({ config, db }), config, db };
}
