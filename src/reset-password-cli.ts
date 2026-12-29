import { existsSync } from "node:fs";
import { loadConfig, loadEnvFile } from "./config.js";
import { openDatabase } from "./db/database.js";
import { HttpError } from "./lib/http-error.js";
import { emailSchema } from "./modules/auth/auth.schemas.js";
import { AuthService } from "./modules/auth/auth.service.js";
import { SessionsRepository } from "./modules/auth/sessions.repository.js";
import { UsersRepository } from "./modules/auth/users.repository.js";

const [address, ...rest] = process.argv.slice(2);
const email = emailSchema.safeParse(address);
if (!email.success || rest.length > 0) {
  console.error("Usage: npm run password:reset -- <email>");
  process.exit(2);
}
loadEnvFile();
const config = loadConfig();
// Opening a file that is missing would create an empty one.
if (!existsSync(config.databasePath)) {
  console.error(`There is no database at ${config.databasePath}`);
  process.exit(1);
}
const db = await openDatabase(config.databasePath);
try {
  const auth = new AuthService(new UsersRepository(db), new SessionsRepository(db), config);
  const password = await auth.resetPassword(email.data);
  console.log(`New password of ${email.data}: ${password}`);
  console.log("Every device is signed out. The password can be changed in the app.");
} catch (error) {
  if (!(error instanceof HttpError)) throw error;
  console.error(error.message);
  process.exitCode = 1;
} finally {
  await db.destroy();
}
