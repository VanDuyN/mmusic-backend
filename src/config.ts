import { randomBytes } from "node:crypto";
import { existsSync } from "node:fs";
import { z } from "zod";

const envSchema = z.object({
  NODE_ENV: z.enum(["development", "test", "production"]).default("development"),
  PORT: z.coerce.number().int().min(0).max(65535).default(3000),
  HOST: z.string().min(1).default("0.0.0.0"),
  DATABASE_PATH: z.string().min(1).default("data/mmusic.db"),
  JWT_SECRET: z.string().min(32).optional(),
  JWT_EXPIRES_IN: z
    .string()
    .regex(/^\d+[smhd]$/, "use a number followed by s, m, h or d, for example 7d")
    .default("7d"),
  AUTH_ATTEMPT_LIMIT: z.coerce.number().int().min(1).default(10),
  CORS_ORIGINS: z.string().default(""),
});

export interface Config {
  env: "development" | "test" | "production";
  port: number;
  host: string;
  databasePath: string;
  jwtSecret: string;
  jwtExpiresInSeconds: number;
  /** Failed sign-in or sign-up requests allowed per address every 15 minutes. */
  authAttemptLimit: number;
  corsOrigins: string[];
}

const SECONDS = { s: 1, m: 60, h: 3600, d: 86_400 } as const;

function toSeconds(value: string): number {
  return Number(value.slice(0, -1)) * SECONDS[value.slice(-1) as keyof typeof SECONDS];
}

/** Reads and validates the environment. Blank values count as "not set". */
export function loadConfig(source: NodeJS.ProcessEnv = process.env): Config {
  const present = Object.fromEntries(Object.entries(source).filter(([, value]) => value !== ""));
  const parsed = envSchema.safeParse(present);
  if (!parsed.success) {
    throw new Error(`Invalid configuration:\n${z.prettifyError(parsed.error)}`);
  }

  const env = parsed.data;
  if (env.NODE_ENV === "production" && !env.JWT_SECRET) {
    throw new Error("JWT_SECRET (at least 32 characters) is required in production");
  }

  return {
    env: env.NODE_ENV,
    port: env.PORT,
    host: env.HOST,
    databasePath: env.DATABASE_PATH,
    jwtSecret: env.JWT_SECRET ?? randomBytes(32).toString("hex"),
    jwtExpiresInSeconds: toSeconds(env.JWT_EXPIRES_IN),
    authAttemptLimit: env.AUTH_ATTEMPT_LIMIT,
    corsOrigins: env.CORS_ORIGINS.split(",")
      .map((origin) => origin.trim())
      .filter(Boolean),
  };
}

export function loadEnvFile(path = ".env"): void {
  if (existsSync(path)) process.loadEnvFile(path);
}
