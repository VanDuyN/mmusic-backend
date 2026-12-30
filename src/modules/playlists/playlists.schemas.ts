import { z } from "zod";
import { emailBodySchema } from "../auth/auth.schemas.js";
import { idBodySchema } from "../catalog/catalog.schemas.js";

/** `/getSongByIds` takes as many ids at once. */
export const MAX_SONGS = 500;

const id = idBodySchema.shape.id;

const name = z
  .string({ error: "Name is required" })
  .trim()
  .min(1, "Name is required")
  .max(100, "Name must be at most 100 characters");

export const createPlaylistSchema = emailBodySchema.extend({ name });
export const playlistBodySchema = emailBodySchema.extend({ id });
export const renamePlaylistSchema = playlistBodySchema.extend({ name });
export const playlistSongSchema = playlistBodySchema.extend({ songId: id });
export const sharedPlaylistSchema = z.object({ code: id });
export const movePlaylistSongSchema = playlistSongSchema.extend({
  to: z
    .number({ error: "to must be a number" })
    .int()
    .min(0)
    .max(MAX_SONGS)
    .describe("The new place of the song, counted from 0"),
});

const playlist = z.object({
  _id: z.string(),
  name: z.string(),
  songs: z.array(z.string()).describe("Song ids, in the order they are played"),
  shareCode: z
    .string()
    .nullable()
    .describe("Opens the playlist for whoever has it; null while it is not shared"),
});

export const playlistResponse = z.object({ status: z.literal(true), success: playlist });
export const sharedPlaylistResponse = z.object({
  status: z.literal(true),
  success: playlist.pick({ name: true, songs: true }),
});
export const playlistsResponse = z.object({ status: z.literal(true), success: z.array(playlist) });
