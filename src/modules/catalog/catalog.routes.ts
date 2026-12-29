import { Router } from "express";
import { catalogController } from "./catalog.controller.js";
import type { CatalogService } from "./catalog.service.js";

/** The catalogue is public: the app lets people browse and listen before they sign in. */
export function catalogRoutes(catalog: CatalogService): Router {
  const controller = catalogController(catalog);
  return Router()
    .get("/getAllArist", controller.artists)
    .get("/getAllCategory", controller.categories)
    .get("/getAllAlbum", controller.albums)
    .get("/getAllSong", controller.songs)
    .post("/getArtistById", controller.artist)
    .post("/getSongByIdArtist", controller.songsByArtist)
    .post("/getSongByIdCategory", controller.songsByCategory)
    .post("/getSongByIds", controller.songsByIds)
    .post("/countPlay", controller.countPlay);
}
