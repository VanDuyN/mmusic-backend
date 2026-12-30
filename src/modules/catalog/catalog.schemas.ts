import { z } from "zod";

const id = z.string().trim().min(1).max(100);

export const idBodySchema = z.object({ id });
export const idsBodySchema = z.object({ ids: z.array(id).max(500) });

/** Each word of a search is compared with every song, so only so many count. */
export const MAX_SEARCH_WORDS = 8;

export const songsQuerySchema = z.object({
  q: z
    .string()
    .trim()
    .min(1)
    .max(100)
    .optional()
    .describe(
      "Words that all have to be in the name of the song or its artist; case and accents do " +
        `not count, and neither does any word after the first ${MAX_SEARCH_WORDS} different ones`,
    ),
  limit: z.coerce.number().int().min(1).max(500).optional().describe("All songs when left out"),
  offset: z.coerce.number().int().min(0).optional().describe("How many songs to skip"),
});

// The field names, misspellings included, are the ones the app parses.

const image = z.string().describe("Path on this server, or empty");

const artist = z.object({ _id: z.string(), name: z.string(), title: z.string(), image });

const album = artist.extend({
  song: z.array(z.string()).describe("Ids of the songs, in album order"),
  idAtrist: z.string(),
  plays: z.number().int().describe("How often its songs were listened to"),
});

const song = z.object({
  _id: z.string(),
  name: z.string(),
  idAtrist: z.array(z.string()),
  idCastegory: z.array(z.string()),
  song: z.string().describe("Path of the audio file on this server"),
  image,
  lirics: z.string().describe("The words alone, one line of the song per line"),
  syncedLyrics: z
    .string()
    .describe("Lyrics with the time of each line, as in an LRC file, or empty"),
});

const answer = <T extends z.ZodType>(success: T) => z.object({ status: z.literal(true), success });

export const artistResponse = answer(artist);
export const artistsResponse = answer(z.array(artist));
export const albumsResponse = answer(z.array(album));
export const songsResponse = answer(z.array(song));
export const songsPageResponse = songsResponse.extend({
  total: z.number().int().describe("How many songs there are on all pages"),
});
