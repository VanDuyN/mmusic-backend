import type { RequestHandler } from "express";
import { requireOwnEmail } from "../auth/auth.middleware.js";
import { emailBodySchema } from "../auth/auth.schemas.js";
import {
  createPlaylistSchema,
  movePlaylistSongSchema,
  playlistBodySchema,
  playlistSongSchema,
  renamePlaylistSchema,
  sharedPlaylistSchema,
} from "./playlists.schemas.js";
import type { PlaylistsService } from "./playlists.service.js";

export function playlistsController(playlists: PlaylistsService) {
  return {
    list: async (req, res) => {
      const user = requireOwnEmail(req, emailBodySchema.parse(req.body).email);
      res.json({ status: true, success: await playlists.list(user.id) });
    },
    create: async (req, res) => {
      const { email, name } = createPlaylistSchema.parse(req.body);
      const user = requireOwnEmail(req, email);
      res.status(201).json({ status: true, success: await playlists.create(user.id, name) });
    },
    rename: async (req, res) => {
      const { email, id, name } = renamePlaylistSchema.parse(req.body);
      const user = requireOwnEmail(req, email);
      res.json({ status: true, success: await playlists.rename(user.id, id, name) });
    },
    remove: async (req, res) => {
      const { email, id } = playlistBodySchema.parse(req.body);
      const user = requireOwnEmail(req, email);
      await playlists.remove(user.id, id);
      res.json({ status: true });
    },
    addSong: async (req, res) => {
      const { email, id, songId } = playlistSongSchema.parse(req.body);
      const user = requireOwnEmail(req, email);
      res.json({ status: true, success: await playlists.addSong(user.id, id, songId) });
    },
    removeSong: async (req, res) => {
      const { email, id, songId } = playlistSongSchema.parse(req.body);
      const user = requireOwnEmail(req, email);
      res.json({ status: true, success: await playlists.removeSong(user.id, id, songId) });
    },
    moveSong: async (req, res) => {
      const { email, id, songId, to } = movePlaylistSongSchema.parse(req.body);
      const user = requireOwnEmail(req, email);
      res.json({ status: true, success: await playlists.moveSong(user.id, id, songId, to) });
    },
    share: async (req, res) => {
      const { email, id } = playlistBodySchema.parse(req.body);
      const user = requireOwnEmail(req, email);
      res.json({ status: true, success: await playlists.share(user.id, id) });
    },
    stopSharing: async (req, res) => {
      const { email, id } = playlistBodySchema.parse(req.body);
      const user = requireOwnEmail(req, email);
      res.json({ status: true, success: await playlists.stopSharing(user.id, id) });
    },
    shared: async (req, res) => {
      const { code } = sharedPlaylistSchema.parse(req.body);
      res.json({ status: true, success: await playlists.shared(code) });
    },
  } satisfies Record<string, RequestHandler>;
}
