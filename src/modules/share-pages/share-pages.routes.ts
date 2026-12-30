import { Router } from "express";
import type { CatalogService } from "../catalog/catalog.service.js";
import type { PlaylistsService } from "../playlists/playlists.service.js";
import { sharePagesController } from "./share-pages.controller.js";

/** What a shared link opens in a browser. The app makes these addresses. */
export function sharePagesRoutes(deps: {
  catalog: CatalogService;
  playlists: PlaylistsService;
}): Router {
  const controller = sharePagesController(deps);
  return Router()
    .get("/s/songs/:id", controller.song)
    .get("/s/playlists/:code", controller.playlist);
}
