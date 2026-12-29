import { z } from "zod";
import { emailBodySchema } from "../auth/auth.schemas.js";
import { idBodySchema } from "../catalog/catalog.schemas.js";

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

const playlist = z.object({
  _id: z.string(),
  name: z.string(),
  songs: z.array(z.string()).describe("Song ids, in the order they were added"),
});

export const playlistResponse = z.object({ status: z.literal(true), success: playlist });
export const playlistsResponse = z.object({ status: z.literal(true), success: z.array(playlist) });
