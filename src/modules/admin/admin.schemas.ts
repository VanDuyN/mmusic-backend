import { z } from "zod";
import { syncedLyrics } from "../../lib/lrc.js";
import { mediaPath } from "../../lib/media-path.js";

const id = z.string().trim().min(1).max(100);
export const idParams = z.object({ id });

const name = z
  .string({ error: "Name is required" })
  .trim()
  .min(1, "Name is required")
  .max(200, "Name must be at most 200 characters");
const title = z.string().trim().max(2000).default("");
/** Without an image the app shows its own placeholder. */
const image = mediaPath.or(z.literal("")).default("");
const hidden = z.boolean().default(false);

const ids = (max: number) =>
  z
    .array(id)
    .max(max)
    .refine((list) => new Set(list).size === list.length, {
      error: "The same one is listed twice",
    });

/** What an artist and a category have in common. */
export const describedSchema = z.object({ name, title, image, hidden });

export const songSchema = z.object({
  name,
  audio: mediaPath,
  image,
  // Fits the 100 kB a request may have, also when every letter takes three bytes.
  // Together with synced lyrics of that length it does not: that answers 413.
  lyrics: z.string().max(30_000, "Lyrics must be at most 30000 characters").default(""),
  // Optional without a default: an administration that does not know the field
  // must not empty it when it saves something else.
  syncedLyrics: syncedLyrics.optional(),
  artistIds: ids(20).min(1, "A song needs an artist"),
  categoryIds: ids(20).default([]),
  hidden,
});

export const albumSchema = describedSchema.extend({
  artistId: id,
  songIds: ids(500).default([]),
});

export const visibilitySchema = z.object({ hidden: z.boolean() });

const page = {
  q: z.string().trim().max(200).optional(),
  limit: z.coerce.number().int().min(1).max(100).default(20),
  offset: z.coerce.number().int().min(0).max(1e9).default(0),
};
const sort = z.enum(["newest", "name"]).default("newest");
const visibility = z.enum(["all", "visible", "hidden"]).default("all");

export const describedQuery = z.object({ ...page, sort, visibility });
export const albumQuery = z.object({ ...page, sort, visibility, artistId: id.optional() });
export const songQuery = z.object({
  ...page,
  sort: z.enum(["newest", "name", "plays", "favourites"]).default("newest"),
  visibility,
  artistId: id.optional(),
  categoryId: id.optional(),
});
export const userQuery = z.object({
  ...page,
  sort,
  status: z.enum(["all", "active", "locked"]).default("all"),
  role: z.enum(["all", "user", "admin"]).default("all"),
});
export const statsQuery = z.object({
  days: z.coerce.number().int().min(1).max(365).default(30),
  utcOffset: z.coerce
    .number()
    .int()
    .min(-840)
    .max(840)
    .default(0)
    .describe("Minutes east of UTC, to count days where the reader lives: 420 in Vietnam"),
});

const reference = z.object({ id: z.string(), name: z.string(), hidden: z.boolean() });

const described = z.object({
  id: z.string(),
  name: z.string(),
  title: z.string(),
  image: z.string(),
  hidden: z.boolean(),
});
const category = described.extend({ songs: z.number().describe("How many songs it has") });
const artist = category.extend({ albums: z.number() });
const song = z.object({
  id: z.string(),
  name: z.string(),
  audio: z.string(),
  image: z.string(),
  lyrics: z.string(),
  syncedLyrics: z.string(),
  hidden: z.boolean(),
  plays: z.number(),
  favourites: z.number().describe("How many people have it in their favourites"),
  artists: z.array(reference),
  categories: z.array(reference),
});
const album = described.extend({
  artist: reference,
  songs: z.array(reference),
  plays: z.number(),
});
const user = z.object({
  id: z.string(),
  name: z.string(),
  email: z.string(),
  image: z.string(),
  role: z.enum(["user", "admin"]),
  locked: z.boolean(),
  createdAt: z.string().describe("In UTC, or empty for accounts of the first versions"),
});
const userDetail = user.extend({
  favourites: z.number(),
  playlists: z.number().describe("Only how many: playlists are private"),
  sessions: z.number().describe("Devices that are signed in"),
});

export type Reference = z.infer<typeof reference>;
export type AdminCategory = z.infer<typeof category>;
export type AdminArtist = z.infer<typeof artist>;
export type AdminSong = z.infer<typeof song>;
export type AdminAlbum = z.infer<typeof album>;
export type AdminUser = z.infer<typeof user>;
export type AdminUserDetail = z.infer<typeof userDetail>;
export type DescribedInput = z.infer<typeof describedSchema>;
export type SongInput = z.infer<typeof songSchema>;
export type AlbumInput = z.infer<typeof albumSchema>;
export type DescribedFilter = z.infer<typeof describedQuery>;
export type SongFilter = z.infer<typeof songQuery>;
export type AlbumFilter = z.infer<typeof albumQuery>;
export type UserFilter = z.infer<typeof userQuery>;
export type StatsFilter = z.infer<typeof statsQuery>;

const one = <T extends z.ZodType>(data: T) => z.object({ status: z.literal(true), data });
const many = <T extends z.ZodType>(data: T) =>
  z.object({
    status: z.literal(true),
    data: z.array(data),
    total: z.number().describe("On all pages together"),
  });

export const responses = {
  artist: one(artist),
  artists: many(artist),
  category: one(category),
  categories: many(category),
  song: one(song),
  songs: many(song),
  album: one(album),
  albums: many(album),
  user: one(userDetail),
  users: many(user),
  me: one(user.omit({ createdAt: true, locked: true })),
  upload: one(z.object({ path: z.string().describe("To send as `image` or `audio`") })),
};

const counted = z.object({ total: z.number(), hidden: z.number() });
const topSong = z.object({
  id: z.string(),
  name: z.string(),
  image: z.string(),
  hidden: z.boolean(),
  plays: z.number(),
  favourites: z.number(),
});
const stats = z.object({
  songs: counted,
  artists: counted,
  albums: counted,
  categories: counted,
  users: z.object({ total: z.number(), locked: z.number() }),
  plays: z.number(),
  favourites: z.number(),
  playlists: z.number(),
  mostLiked: z.array(topSong).describe("At most ten, without songs nobody likes"),
  mostPlayed: z.array(topSong).describe("At most ten, without songs nobody played"),
  signUps: z
    .array(z.object({ day: z.string(), count: z.number() }))
    .describe("One entry per day, today last"),
});
export type Stats = z.infer<typeof stats>;
export const statsResponse = one(stats);
