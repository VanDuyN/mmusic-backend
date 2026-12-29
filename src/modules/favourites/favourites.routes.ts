import { type RequestHandler, Router } from "express";
import { favouritesController } from "./favourites.controller.js";
import type { FavouritesService } from "./favourites.service.js";

export function favouritesRoutes(deps: {
  favourites: FavouritesService;
  requireAuth: RequestHandler;
}): Router {
  const controller = favouritesController(deps.favourites);
  return Router()
    .post("/getAllFavourite", deps.requireAuth, controller.list)
    .post("/checkFavourite", deps.requireAuth, controller.check)
    .post("/addFavourite", deps.requireAuth, controller.add)
    .post("/deleteFavourite", deps.requireAuth, controller.remove);
}
