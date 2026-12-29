import { loadConfig, loadEnvFile } from "../src/config.js";
import { openDatabase } from "../src/db/database.js";
import { seed } from "../src/seed/seed.js";

loadEnvFile();
const config = loadConfig();
const db = await openDatabase(config.databasePath);
await seed(db, config);
await db.destroy();
console.log(`Seeded ${config.databasePath}`);
