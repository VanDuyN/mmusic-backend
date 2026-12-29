import { createApp } from "./app.js";
import { loadConfig, loadEnvFile } from "./config.js";
import { openDatabase } from "./db/database.js";
import { createLogger } from "./lib/logger.js";
import { stopServer } from "./lib/stop-server.js";
import { hasCatalog, seed } from "./seed/seed.js";

loadEnvFile();
const config = loadConfig();
const logger = createLogger(config);
const db = await openDatabase(config.databasePath);

if (!process.env.JWT_SECRET) {
  logger.warn(
    "JWT_SECRET is not set: using a random one, so sessions end when the server restarts.",
  );
}

if (config.seedOnStart && !(await hasCatalog(db))) {
  await seed(db, config);
  logger.info("The database was empty: loaded the demo catalogue.");
}

const server = createApp({ config, db, logger }).listen(
  config.port,
  config.host,
  (error?: Error) => {
    if (error) throw error;
    logger.info(`MMusic API listening on http://localhost:${config.port}`);
  },
);

let stopping = false;

async function shutdown(): Promise<void> {
  // The terminal and npm can both pass on the same Ctrl+C.
  if (stopping) return;
  stopping = true;
  // Less than the ten seconds Docker waits before it kills the process.
  await stopServer(server, 5000);
  await db.destroy();
  process.exit(0);
}

process.on("SIGINT", shutdown);
process.on("SIGTERM", shutdown);
