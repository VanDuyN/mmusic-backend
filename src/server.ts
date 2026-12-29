import { createApp } from "./app.js";
import { loadConfig, loadEnvFile } from "./config.js";
import { openDatabase } from "./db/database.js";
import { hasCatalog, seed } from "./seed/seed.js";

loadEnvFile();
const config = loadConfig();
const db = await openDatabase(config.databasePath);

if (!process.env.JWT_SECRET) {
  console.warn(
    "JWT_SECRET is not set: using a random one, so sessions end when the server restarts.",
  );
}

if (config.seedOnStart && !(await hasCatalog(db))) {
  await seed(db, config);
  console.log("The database was empty: loaded the demo catalogue.");
}

const server = createApp({ config, db }).listen(config.port, config.host, (error?: Error) => {
  if (error) throw error;
  console.log(`MMusic API listening on http://localhost:${config.port}`);
});

function shutdown(): void {
  server.close(() => {
    void db.destroy().finally(() => process.exit(0));
  });
  // Audio streams can stay open for minutes; do not let them hold up a restart.
  server.closeAllConnections();
}

process.on("SIGINT", shutdown);
process.on("SIGTERM", shutdown);
