import cors from "cors";
import express, { type Express } from "express";
import helmet from "helmet";
import type { Config } from "./config.js";
import type { Database } from "./db/database.js";
import { errorHandler, notFound } from "./middleware/errors.js";

export interface AppDependencies {
  config: Config;
  db: Database;
}

export function createApp({ config, db }: AppDependencies): Express {
  const app = express();
  app.disable("x-powered-by");
  app.use(helmet({ crossOriginResourcePolicy: { policy: "cross-origin" } }));
  if (config.corsOrigins.length > 0) app.use(cors({ origin: config.corsOrigins }));
  app.use(express.json({ limit: "100kb" }));

  app.get("/health", (_req, res) => {
    db.prepare("SELECT 1").get();
    res.json({ status: true });
  });

  app.use(notFound);
  app.use(errorHandler);
  return app;
}
