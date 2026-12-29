import { Router } from "express";
import { HttpError } from "../../lib/http-error.js";
import type { CatalogRepository } from "./catalog.repository.js";
import { idBodySchema, idsBodySchema } from "./catalog.schemas.js";

/** The catalogue is public: the app lets people browse and listen before they sign in. */
export function catalogRoutes(catalog: CatalogRepository): Router {
  const router = Router();

  router.get("/getAllArist", async (_req, res) => {
    res.json({ status: true, success: await catalog.artists() });
  });
  router.get("/getAllCategory", async (_req, res) => {
    res.json({ status: true, success: await catalog.categories() });
  });
  router.get("/getAllAlbum", async (_req, res) => {
    res.json({ status: true, success: await catalog.albums() });
  });
  router.get("/getAllSong", async (_req, res) => {
    res.json({ status: true, success: await catalog.songs() });
  });

  router.post("/getArtistById", async (req, res) => {
    const artist = await catalog.artist(idBodySchema.parse(req.body).id);
    if (!artist) throw new HttpError(404, "Artist not found");
    res.json({ status: true, success: artist });
  });
  router.post("/getSongByIdArtist", async (req, res) => {
    res.json({
      status: true,
      success: await catalog.songsByArtist(idBodySchema.parse(req.body).id),
    });
  });
  router.post("/getSongByIdCategory", async (req, res) => {
    res.json({
      status: true,
      success: await catalog.songsByCategory(idBodySchema.parse(req.body).id),
    });
  });
  router.post("/getSongByIds", async (req, res) => {
    res.json({
      status: true,
      success: await catalog.songsByIds(idsBodySchema.parse(req.body).ids),
    });
  });

  return router;
}
