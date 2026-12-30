import type { RequestHandler } from "express";
import { withoutTimes } from "../../lib/lrc.js";
import type { Album, Artist, Song } from "./catalog.repository.js";
import { idBodySchema, idsBodySchema, songsQuerySchema } from "./catalog.schemas.js";
import type { CatalogService } from "./catalog.service.js";

export function catalogController(catalog: CatalogService) {
  return {
    artists: async (_req, res) => {
      res.json({ status: true, success: (await catalog.artists()).map(artistJson) });
    },
    categories: async (_req, res) => {
      res.json({ status: true, success: (await catalog.categories()).map(artistJson) });
    },
    albums: async (_req, res) => {
      res.json({ status: true, success: (await catalog.albums()).map(albumJson) });
    },
    songs: async (req, res) => {
      const { songs, total } = await catalog.songs(songsQuerySchema.parse(req.query));
      res.json({ status: true, success: songs.map(songJson), total });
    },

    artist: async (req, res) => {
      const artist = await catalog.artist(idBodySchema.parse(req.body).id);
      res.json({ status: true, success: artistJson(artist) });
    },
    songsByArtist: async (req, res) => {
      const songs = await catalog.songsByArtist(idBodySchema.parse(req.body).id);
      res.json({ status: true, success: songs.map(songJson) });
    },
    songsByCategory: async (req, res) => {
      const songs = await catalog.songsByCategory(idBodySchema.parse(req.body).id);
      res.json({ status: true, success: songs.map(songJson) });
    },
    songsByIds: async (req, res) => {
      const songs = await catalog.songsByIds(idsBodySchema.parse(req.body).ids);
      res.json({ status: true, success: songs.map(songJson) });
    },
    countPlay: async (req, res) => {
      await catalog.countPlay(idBodySchema.parse(req.body).id);
      res.json({ status: true });
    },
  } satisfies Record<string, RequestHandler>;
}

// The field names, misspellings included, are the ones the app parses. Changing
// one here breaks installed copies of the app.

function artistJson({ id, name, title, image }: Artist) {
  return { _id: id, name, title, image };
}

function albumJson(album: Album) {
  return {
    ...artistJson(album),
    song: album.songIds,
    idAtrist: album.artistId,
    plays: album.plays,
  };
}

function songJson(song: Song) {
  return {
    _id: song.id,
    name: song.name,
    idAtrist: song.artistIds,
    idCastegory: song.categoryIds,
    song: song.audio,
    image: song.image,
    // Apps from before the times show only this one.
    lirics: song.lyrics || withoutTimes(song.syncedLyrics),
    syncedLyrics: song.syncedLyrics,
  };
}
