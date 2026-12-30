import { isPublic, loadConfig, loadEnvFile } from "../config.js";
import { BackupError, backupDatabase } from "./backup.js";

const [target, ...rest] = process.argv.slice(2);
if (!target || target.startsWith("-") || rest.length > 0) {
  console.error("Usage: npm run database:backup -- <new file>");
  process.exit(2);
}
loadEnvFile();
const { databasePath, mediaPath } = loadConfig();
if (isPublic(target, mediaPath)) {
  console.error(`${target} is inside the media folder, where anyone can download it`);
  process.exit(1);
}
try {
  backupDatabase(databasePath, target);
  console.log(`${databasePath} copied to ${target}`);
} catch (error) {
  if (!(error instanceof BackupError)) throw error;
  console.error(error.message);
  process.exitCode = 1;
}
