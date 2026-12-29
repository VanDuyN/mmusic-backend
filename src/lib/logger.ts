import { type DestinationStream, type Logger, pino } from "pino";
import type { Config } from "../config.js";

/** One JSON line per event on standard output; `npm run dev` makes it readable. */
export function createLogger(config: Pick<Config, "logLevel">, stream?: DestinationStream): Logger {
  const options = { level: config.logLevel, base: undefined };
  return stream ? pino(options, stream) : pino(options);
}
