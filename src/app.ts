import compression from "compression";
import cors from "cors";
import express, { type Express } from "express";
import helmet from "helmet";
import { sql } from "kysely";
import type { Logger } from "pino";
import swaggerUi from "swagger-ui-express";
import { apiDocument } from "./api-document.js";
import { bundledMediaPath, type Config } from "./config.js";
import type { Database } from "./db/database.js";
import { createLogger } from "./lib/logger.js";
import { errorHandler, notFound } from "./middleware/errors.js";
import { apiLimiter, loginLimiter, registerLimiter } from "./middleware/rate-limit.js";
import { requestLog } from "./middleware/request-log.js";
import { adminRoutes } from "./modules/admin/admin.routes.js";
import { AdminCatalogRepository } from "./modules/admin/admin-catalog.repository.js";
import { AdminCatalogService } from "./modules/admin/admin-catalog.service.js";
import { AdminStatsRepository } from "./modules/admin/admin-stats.repository.js";
import { AdminUsersRepository } from "./modules/admin/admin-users.repository.js";
import { AdminUsersService } from "./modules/admin/admin-users.service.js";
import { MediaService } from "./modules/admin/media.service.js";
import { authenticate } from "./modules/auth/auth.middleware.js";
import { authRoutes } from "./modules/auth/auth.routes.js";
import { AuthService } from "./modules/auth/auth.service.js";
import { SessionsRepository } from "./modules/auth/sessions.repository.js";
import { UsersRepository } from "./modules/auth/users.repository.js";
import { CatalogRepository } from "./modules/catalog/catalog.repository.js";
import { catalogRoutes } from "./modules/catalog/catalog.routes.js";
import { CatalogService } from "./modules/catalog/catalog.service.js";
import { FavouritesRepository } from "./modules/favourites/favourites.repository.js";
import { favouritesRoutes } from "./modules/favourites/favourites.routes.js";
import { FavouritesService } from "./modules/favourites/favourites.service.js";
import { HistoryRepository } from "./modules/history/history.repository.js";
import { historyRoutes } from "./modules/history/history.routes.js";
import { HistoryService } from "./modules/history/history.service.js";
import { PlaylistsRepository } from "./modules/playlists/playlists.repository.js";
import { playlistsRoutes } from "./modules/playlists/playlists.routes.js";
import { PlaylistsService } from "./modules/playlists/playlists.service.js";
import { sharePagesRoutes } from "./modules/share-pages/share-pages.routes.js";
import { SuggestionsRepository } from "./modules/suggestions/suggestions.repository.js";
import { suggestionsRoutes } from "./modules/suggestions/suggestions.routes.js";
import { SuggestionsService } from "./modules/suggestions/suggestions.service.js";

export interface AppDependencies {
  config: Config;
  db: Database;
  /** Made from the config when left out. */
  logger?: Logger;
}

export function createApp({ config, db, logger = createLogger(config) }: AppDependencies): Express {
  const app = express();
  app.disable("x-powered-by");
  // With 0 the rate limiter would not warn about a proxy nobody configured.
  app.set("trust proxy", config.trustProxyHops || false);
  app.use(requestLog(logger));
  app.use(
    helmet({
      crossOriginResourcePolicy: { policy: "cross-origin" },
      // Would send the /docs page to https for its own files, also where the
      // server is reached over plain http on a local network.
      contentSecurityPolicy: { directives: { upgradeInsecureRequests: null } },
    }),
  );
  if (config.corsOrigins.length > 0) app.use(cors({ origin: config.corsOrigins }));

  app.get("/health", async (_req, res) => {
    await sql`SELECT 1`.execute(db);
    res.json({ status: true });
  });

  // Songs seek with Range requests, which express.static answers.
  for (const folder of new Set([config.mediaPath, bundledMediaPath])) {
    app.use(express.static(folder, { index: false, redirect: false, maxAge: "1h" }));
  }

  app.use(apiLimiter(config.apiLimit));
  app.use(express.json({ limit: "100kb" }));
  // After the media: sound and pictures are compressed already, and a Range
  // counts the bytes of the file itself.
  app.use(compression());

  app.get("/openapi.json", (_req, res) => void res.json(apiDocument));
  app.use("/docs", swaggerUi.serve, swaggerUi.setup(apiDocument));

  const auth = new AuthService(new UsersRepository(db), new SessionsRepository(db), config);
  const catalog = new CatalogService(new CatalogRepository(db));
  const favourites = new FavouritesService(new FavouritesRepository(db), catalog);
  const history = new HistoryService(new HistoryRepository(db));
  const playlists = new PlaylistsService(new PlaylistsRepository(db), catalog);
  const suggestions = new SuggestionsService(new SuggestionsRepository(db), history, favourites);
  const media = new MediaService([config.mediaPath, bundledMediaPath]);
  const requireAuth = authenticate(auth);

  app.use(
    authRoutes({
      auth,
      requireAuth,
      loginLimiter: loginLimiter(config.loginFailureLimit),
      registerLimiter: registerLimiter(config.registerLimit),
      // Same guessing game as signing in, so the same limit, counted apart.
      passwordLimiter: loginLimiter(config.loginFailureLimit),
    }),
  );
  app.use(catalogRoutes(catalog));
  app.use(favouritesRoutes({ favourites, requireAuth }));
  app.use(historyRoutes({ history, requireAuth }));
  app.use(playlistsRoutes({ playlists, requireAuth }));
  app.use(sharePagesRoutes({ catalog, playlists }));
  app.use(suggestionsRoutes({ suggestions, requireAuth }));
  app.use(
    adminRoutes({
      requireAuth,
      media,
      catalog: new AdminCatalogService(new AdminCatalogRepository(db), media),
      users: new AdminUsersService(new AdminUsersRepository(db)),
      stats: new AdminStatsRepository(db),
    }),
  );

  app.use(notFound);
  app.use(errorHandler);
  return app;
}
