import { randomBytes } from "node:crypto";
import { existsSync, realpathSync } from "node:fs";
import { basename, dirname, isAbsolute, join, relative, resolve, sep } from "node:path";
import { z } from "zod";

const envSchema = z.object({
  NODE_ENV: z.enum(["development", "test", "production"]).default("development"),
  PORT: z.coerce.number().int().min(0).max(65535).default(3000),
  HOST: z.string().min(1).default("0.0.0.0"),
  DATABASE_PATH: z.string().min(1).default("data/mmusic.db"),
  JWT_SECRET: z.string().min(32).optional(),
  JWT_EXPIRES_IN: z
    .string()
    .regex(/^[1-9]\d*[smhd]$/, "use a number above 0 followed by s, m, h or d, for example 7d")
    .default("7d"),
  LOG_LEVEL: z.enum(["fatal", "error", "warn", "info", "debug", "silent"]).optional(),
  API_LIMIT: z.coerce.number().int().min(1).default(300),
  LOGIN_FAILURE_LIMIT: z.coerce.number().int().min(1).default(10),
  REGISTER_LIMIT: z.coerce.number().int().min(1).default(10),
  TRUST_PROXY_HOPS: z.coerce.number().int().min(0).default(0),
  MEDIA_PATH: z
    .string()
    .refine((path) => existsSync(path), "there is no such folder")
    .optional(),
  SEED_ON_START: z.enum(["true", "false"]).optional(),
  DEMO_EMAIL: z.email().toLowerCase().optional(),
  DEMO_PASSWORD: z.string().min(8).optional(),
  CORS_ORIGINS: z.string().default(""),
});

export interface Config {
  env: "development" | "test" | "production";
  port: number;
  host: string;
  databasePath: string;
  jwtSecret: string;
  jwtExpiresInSeconds: number;
  logLevel: string;
  /** Requests to the API, media not counted, allowed per address every minute. */
  apiLimit: number;
  /** Failed sign-ins allowed per address every 15 minutes. */
  loginFailureLimit: number;
  /** Sign-up requests, successful or not, allowed per address every hour. */
  registerLimit: number;
  /** Reverse proxies in front of the server. 0 ignores X-Forwarded-For. */
  trustProxyHops: number;
  /** Folder served at the root URL: images/ and audio/. */
  mediaPath: string;
  /** Load the demo catalogue at start when the database has no songs. */
  seedOnStart: boolean;
  /** Account created together with the demo catalogue. Never created in production. */
  demoAccount: { email: string; password: string } | null;
  corsOrigins: string[];
}

/** The demo catalogue's files, and the picture every new account starts with. */
export const bundledMediaPath = join(import.meta.dirname, "..", "public");

const SECONDS = { s: 1, m: 60, h: 3600, d: 86_400 } as const;

function toSeconds(value: string): number {
  return Number(value.slice(0, -1)) * SECONDS[value.slice(-1) as keyof typeof SECONDS];
}

/** Follows links in the part of the path that exists. */
function realPath(path: string): string {
  const full = resolve(path);
  if (existsSync(full) || dirname(full) === full) return realpathSync(full);
  return join(realPath(dirname(full)), basename(full));
}

function isInside(folder: string, path: string): boolean {
  const way = relative(realPath(folder), realPath(path));
  return way !== ".." && !way.startsWith(`..${sep}`) && !isAbsolute(way);
}

/** Whether anyone can download this file: it is in a folder the server serves. */
export function isPublic(path: string, mediaPath: string): boolean {
  return [mediaPath, bundledMediaPath].some((folder) => isInside(folder, path));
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

  const mediaPath = resolve(env.MEDIA_PATH ?? bundledMediaPath);
  if (isPublic(env.DATABASE_PATH, mediaPath)) {
    throw new Error("DATABASE_PATH is inside the media folder, which is public. Move one of them.");
  }

  const demoAccount =
    env.NODE_ENV !== "production" && env.DEMO_EMAIL && env.DEMO_PASSWORD
      ? { email: env.DEMO_EMAIL, password: env.DEMO_PASSWORD }
      : null;

  return {
    env: env.NODE_ENV,
    port: env.PORT,
    host: env.HOST,
    databasePath: env.DATABASE_PATH,
    jwtSecret: env.JWT_SECRET ?? randomBytes(32).toString("hex"),
    jwtExpiresInSeconds: toSeconds(env.JWT_EXPIRES_IN),
    logLevel: env.LOG_LEVEL ?? (env.NODE_ENV === "test" ? "silent" : "info"),
    apiLimit: env.API_LIMIT,
    loginFailureLimit: env.LOGIN_FAILURE_LIMIT,
    registerLimit: env.REGISTER_LIMIT,
    trustProxyHops: env.TRUST_PROXY_HOPS,
    mediaPath,
    seedOnStart: env.SEED_ON_START ? env.SEED_ON_START === "true" : env.NODE_ENV === "development",
    demoAccount,
    corsOrigins: env.CORS_ORIGINS.split(",")
      .map((origin) => origin.trim())
      .filter(Boolean),
  };
}

export function loadEnvFile(path = ".env"): void {
  if (existsSync(path)) process.loadEnvFile(path);
}
