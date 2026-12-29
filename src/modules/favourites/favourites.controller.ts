import type { Request, RequestHandler } from "express";
import { requireOwnEmail } from "../auth/auth.middleware.js";
import { emailBodySchema } from "../auth/auth.schemas.js";
import { favouriteBodySchema } from "./favourites.schemas.js";
import type { FavouritesService } from "./favourites.service.js";

export function favouritesController(favourites: FavouritesService) {
  return {
    list: async (req, res) => {
      const user = requireOwnEmail(req, emailBodySchema.parse(req.body).email);
      res.json({ status: true, success: await favourites.list(user.id) });
    },
    // Here `status` is the answer itself: true when the song is a favourite.
    check: async (req, res) => {
      const { userId, songId } = readTarget(req);
      res.json({ status: await favourites.has(userId, songId) });
    },
    add: async (req, res) => {
      const { userId, songId } = readTarget(req);
      await favourites.add(userId, songId);
      res.json({ status: true });
    },
    remove: async (req, res) => {
      const { userId, songId } = readTarget(req);
      await favourites.remove(userId, songId);
      res.json({ status: true });
    },
  } satisfies Record<string, RequestHandler>;
}

function readTarget(req: Request): { userId: string; songId: string } {
  const { id, email } = favouriteBodySchema.parse(req.body);
  return { userId: requireOwnEmail(req, email).id, songId: id };
}
