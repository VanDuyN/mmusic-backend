import { parseArgs } from "node:util";
import { loadConfig, loadEnvFile } from "./config.js";
import { openDatabase } from "./db/database.js";
import { HttpError } from "./lib/http-error.js";
import { emailSchema } from "./modules/auth/auth.schemas.js";
import { AuthService } from "./modules/auth/auth.service.js";
import { SessionsRepository } from "./modules/auth/sessions.repository.js";
import { UsersRepository } from "./modules/auth/users.repository.js";

const { email, revoke } = readArguments();
loadEnvFile();
const config = loadConfig();
// Made when missing, so that a new server can have its administrator first.
const db = await openDatabase(config.databasePath);
try {
  const auth = new AuthService(new UsersRepository(db), new SessionsRepository(db), config);
  if (revoke) {
    await auth.revokeAdmin(email);
    console.log(`${email} is no longer an administrator.`);
  } else {
    const password = await auth.makeAdmin(email, "Administrator");
    console.log(`${email} is an administrator.`);
    console.log(`New password: ${password}`);
    console.log("An older password no longer works, and every device is signed out.");
  }
} catch (error) {
  if (!(error instanceof HttpError)) throw error;
  console.error(error.message);
  process.exitCode = 1;
} finally {
  await db.destroy();
}

function readArguments(): { email: string; revoke: boolean } {
  try {
    const { values, positionals } = parseArgs({
      allowPositionals: true,
      options: { revoke: { type: "boolean", default: false } },
    });
    if (positionals.length !== 1) throw new Error("One email is needed");
    return { email: emailSchema.parse(positionals[0]), revoke: values.revoke };
  } catch {
    console.error("Usage: npm run admin:create -- <email> [--revoke]");
    process.exit(2);
  }
}
