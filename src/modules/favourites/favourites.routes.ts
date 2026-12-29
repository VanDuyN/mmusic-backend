import { type RequestHandler, Router } from "express";
import { z } from "zod";
import { HttpError } from "../../lib/http-error.js";
import { requireOwnEmail } from "../../middleware/authenticate.js";
import { emailBodySchema } from "../auth/auth.schemas.js";
import type { CatalogRepository } from "../catalog/catalog.repository.js";
import { idBodySchema } from "../catalog/catalog.schemas.js";
import type { FavouritesRepository } from "./favourites.repository.js";

const favouriteBodySchema = z.object({ ...idBodySchema.shape, ...emailBodySchema.shape });

export function favouritesRoutes(deps: {
  favourites: FavouritesRepository;
  catalog: CatalogRepository;
  requireAuth: RequestHandler;
}): Router {
  const { favourites, catalog, requireAuth } = deps;
  const router = Router();

  router.post("/getAllFavourite", requireAuth, async (req, res) => {
    const user = requireOwnEmail(req, emailBodySchema.parse(req.body).email);
    res.json({ status: true, success: await favourites.songIds(user.id) });
  });

  // Here `status` is the answer itself: true when the song is a favourite.
  router.post("/checkFavourite", requireAuth, async (req, res) => {
    const { id, email } = favouriteBodySchema.parse(req.body);
    res.json({ status: await favourites.has(requireOwnEmail(req, email).id, id) });
  });

  // Adding twice or removing something absent succeeds, so a retry is harmless.
  router.post("/addFavourite", requireAuth, async (req, res) => {
    const { id, email } = favouriteBodySchema.parse(req.body);
    const user = requireOwnEmail(req, email);
    if (!(await catalog.songExists(id))) throw new HttpError(404, "Song not found");
    await favourites.add(user.id, id);
    res.json({ status: true });
  });

  router.post("/deleteFavourite", requireAuth, async (req, res) => {
    const { id, email } = favouriteBodySchema.parse(req.body);
    await favourites.remove(requireOwnEmail(req, email).id, id);
    res.json({ status: true });
  });

  return router;
}
