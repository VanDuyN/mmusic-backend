import cors from "cors";
import express, { type Express } from "express";
import helmet from "helmet";
import { sql } from "kysely";
import type { Config } from "./config.js";
import type { Database } from "./db/database.js";
import { authenticate } from "./middleware/authenticate.js";
import { errorHandler, notFound } from "./middleware/errors.js";
import { loginLimiter, registerLimiter } from "./middleware/rate-limit.js";
import { authRoutes } from "./modules/auth/auth.routes.js";
import { AuthService } from "./modules/auth/auth.service.js";
import { UsersRepository } from "./modules/auth/users.repository.js";
import { CatalogRepository } from "./modules/catalog/catalog.repository.js";
import { catalogRoutes } from "./modules/catalog/catalog.routes.js";
import { FavouritesRepository } from "./modules/favourites/favourites.repository.js";
import { favouritesRoutes } from "./modules/favourites/favourites.routes.js";

export interface AppDependencies {
  config: Config;
  db: Database;
}

export function createApp({ config, db }: AppDependencies): Express {
  const app = express();
  app.disable("x-powered-by");
  app.set("trust proxy", config.trustProxyHops);
  app.use(helmet({ crossOriginResourcePolicy: { policy: "cross-origin" } }));
  if (config.corsOrigins.length > 0) app.use(cors({ origin: config.corsOrigins }));
  app.use(express.json({ limit: "100kb" }));

  app.get("/health", async (_req, res) => {
    await sql`SELECT 1`.execute(db);
    res.json({ status: true });
  });

  // Songs seek with Range requests, which express.static answers.
  app.use(express.static(config.mediaPath, { index: false, redirect: false, maxAge: "1h" }));

  const users = new UsersRepository(db);
  const requireAuth = authenticate(users, config);

  app.use(
    authRoutes({
      service: new AuthService(users, config),
      requireAuth,
      loginLimiter: loginLimiter(config.loginFailureLimit),
      registerLimiter: registerLimiter(config.registerLimit),
    }),
  );

  const catalog = new CatalogRepository(db);
  app.use(catalogRoutes(catalog));
  app.use(favouritesRoutes({ favourites: new FavouritesRepository(db), catalog, requireAuth }));

  app.use(notFound);
  app.use(errorHandler);
  return app;
}
