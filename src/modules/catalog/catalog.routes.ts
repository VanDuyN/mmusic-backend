import { Router } from "express";
import { HttpError } from "../../lib/http-error.js";
import type { CatalogRepository } from "./catalog.repository.js";
import { idBodySchema, idsBodySchema } from "./catalog.schemas.js";

/** The catalogue is public: the app lets people browse and listen before they sign in. */
export function catalogRoutes(catalog: CatalogRepository): Router {
  const router = Router();

  router.get("/getAllArist", (_req, res) => {
    res.json({ status: true, success: catalog.artists() });
  });
  router.get("/getAllCategory", (_req, res) => {
    res.json({ status: true, success: catalog.categories() });
  });
  router.get("/getAllAlbum", (_req, res) => {
    res.json({ status: true, success: catalog.albums() });
  });
  router.get("/getAllSong", (_req, res) => {
    res.json({ status: true, success: catalog.songs() });
  });

  router.post("/getArtistById", (req, res) => {
    const artist = catalog.artist(idBodySchema.parse(req.body).id);
    if (!artist) throw new HttpError(404, "Artist not found");
    res.json({ status: true, success: artist });
  });
  router.post("/getSongByIdArtist", (req, res) => {
    res.json({ status: true, success: catalog.songsByArtist(idBodySchema.parse(req.body).id) });
  });
  router.post("/getSongByIdCategory", (req, res) => {
    res.json({ status: true, success: catalog.songsByCategory(idBodySchema.parse(req.body).id) });
  });
  router.post("/getSongByIds", (req, res) => {
    res.json({ status: true, success: catalog.songsByIds(idsBodySchema.parse(req.body).ids) });
  });

  return router;
}
