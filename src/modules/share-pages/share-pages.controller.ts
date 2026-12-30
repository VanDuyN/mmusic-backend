import type { Request, RequestHandler, Response } from "express";
import { HttpError } from "../../lib/http-error.js";
import type { CatalogService } from "../catalog/catalog.service.js";
import type { PlaylistsService } from "../playlists/playlists.service.js";
import { gonePage, type Language, playlistPage, songPage } from "./share-pages.html.js";

export function sharePagesController(deps: {
  catalog: CatalogService;
  playlists: PlaylistsService;
}) {
  return {
    song: async (req, res) => {
      const id = String(req.params.id);
      const [song] = await deps.catalog.songsByIds([id]);
      if (!song) return send(req, res.status(404), gonePage);
      const artists = (await deps.catalog.artists())
        .filter((artist) => song.artistIds.includes(artist.id))
        .map((artist) => artist.name);
      send(req, res, (language) => songPage(language, { id, name: song.name, artists }));
    },
    playlist: async (req, res) => {
      const code = String(req.params.code);
      const playlist = await deps.playlists.shared(code).catch((error) => {
        if (error instanceof HttpError && error.status === 404) return undefined;
        throw error;
      });
      if (!playlist) return send(req, res.status(404), gonePage);
      const { name, songs } = playlist;
      send(req, res, (language) => playlistPage(language, { code, name, count: songs.length }));
    },
  } satisfies Record<string, RequestHandler>;
}

function send(req: Request, res: Response, page: (language: Language) => string): void {
  const language = req.acceptsLanguages("vi", "en") === "en" ? "en" : "vi";
  res.vary("Accept-Language");
  // A link that was taken back must stop working, and is not for search engines.
  res.set({ "Cache-Control": "no-cache", "X-Robots-Tag": "noindex" });
  res.type("html").send(page(language));
}
