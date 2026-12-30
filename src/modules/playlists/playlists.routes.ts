import { type RequestHandler, Router } from "express";
import { playlistsController } from "./playlists.controller.js";
import type { PlaylistsService } from "./playlists.service.js";

export function playlistsRoutes(deps: {
  playlists: PlaylistsService;
  requireAuth: RequestHandler;
}): Router {
  const controller = playlistsController(deps.playlists);
  return Router()
    .post("/getAllPlaylist", deps.requireAuth, controller.list)
    .post("/createPlaylist", deps.requireAuth, controller.create)
    .post("/renamePlaylist", deps.requireAuth, controller.rename)
    .post("/deletePlaylist", deps.requireAuth, controller.remove)
    .post("/addSongToPlaylist", deps.requireAuth, controller.addSong)
    .post("/removeSongFromPlaylist", deps.requireAuth, controller.removeSong)
    .post("/moveSongInPlaylist", deps.requireAuth, controller.moveSong)
    .post("/sharePlaylist", deps.requireAuth, controller.share)
    .post("/stopSharingPlaylist", deps.requireAuth, controller.stopSharing)
    .post("/getSharedPlaylist", controller.shared);
}
