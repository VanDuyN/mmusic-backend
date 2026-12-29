import type { Transaction } from "kysely";
import { z } from "zod";
import type { Schema } from "../db/schema.js";

/** A path below the media folder, the way the app gets it: `audio/song.mp3`. */
const mediaPath = z
  .string()
  .regex(/^[^/\\:?#%][^\\:?#%]*$/, "must be a path inside the media folder, such as audio/song.mp3")
  .refine((path) => path.split("/").every((part) => part !== "" && !part.startsWith(".")), {
    error: "must not contain empty parts or parts that start with a dot",
  });

const id = z.string().trim().min(1).max(100);
const name = z.string().trim().min(1).max(200);
/** Without an image the app shows its own placeholder. */
const image = mediaPath.or(z.literal("")).default("");
const described = z.strictObject({ id, name, title: z.string().default(""), image });

export const catalogueSchema = z
  .strictObject({
    artists: z.array(described).default([]),
    categories: z.array(described).default([]),
    songs: z
      .array(
        z.strictObject({
          id,
          name,
          audio: mediaPath,
          image,
          lyrics: z.string().default(""),
          artistIds: z.array(id).min(1),
          categoryIds: z.array(id).default([]),
        }),
      )
      .default([]),
    albums: z
      .array(described.extend({ artistId: id, songIds: z.array(id).default([]) }))
      .default([]),
  })
  .superRefine((catalogue, context) => {
    const report = (path: (string | number)[], message: string) =>
      context.addIssue({ code: "custom", path, message });

    const idsOf = (kind: keyof typeof catalogue) => {
      const seen = new Set<string>();
      catalogue[kind].forEach((item, index) => {
        if (seen.has(item.id)) report([kind, index, "id"], `"${item.id}" is used twice`);
        seen.add(item.id);
      });
      return seen;
    };
    const artists = idsOf("artists");
    const categories = idsOf("categories");
    const songs = idsOf("songs");
    idsOf("albums");

    const checkAll = (known: Set<string>, what: string, ids: string[], path: (string | number)[]) =>
      ids.forEach((id, index) => {
        if (!known.has(id)) report([...path, index], `no ${what} has the id "${id}"`);
        if (ids.indexOf(id) !== index) report([...path, index], `"${id}" is listed twice`);
      });
    catalogue.songs.forEach((song, index) => {
      checkAll(artists, "artist", song.artistIds, ["songs", index, "artistIds"]);
      checkAll(categories, "category", song.categoryIds, ["songs", index, "categoryIds"]);
    });
    catalogue.albums.forEach((album, index) => {
      checkAll(artists, "artist", [album.artistId], ["albums", index, "artistId"]);
      checkAll(songs, "song", album.songIds, ["albums", index, "songIds"]);
    });
  });

/** Everything the app can browse, complete in itself: ids refer to items in it. */
export type Catalogue = z.infer<typeof catalogueSchema>;

/** Adds what is new and updates what has the same id. Leaves everything else alone. */
export async function writeCatalogue(
  trx: Transaction<Schema>,
  catalogue: Catalogue,
): Promise<void> {
  for (const table of ["artists", "categories"] as const) {
    for (const { id, ...values } of catalogue[table]) {
      await trx
        .insertInto(table)
        .values({ id, ...values })
        .onConflict((conflict) => conflict.column("id").doUpdateSet(values))
        .execute();
    }
  }

  for (const { id, artistIds, categoryIds, ...values } of catalogue.songs) {
    await trx
      .insertInto("songs")
      .values({ id, ...values })
      .onConflict((conflict) => conflict.column("id").doUpdateSet(values))
      .execute();

    await trx.deleteFrom("song_artists").where("song_id", "=", id).execute();
    await trx
      .insertInto("song_artists")
      .values(artistIds.map((artist_id, position) => ({ song_id: id, artist_id, position })))
      .execute();
    await trx.deleteFrom("song_categories").where("song_id", "=", id).execute();
    if (categoryIds.length > 0) {
      await trx
        .insertInto("song_categories")
        .values(
          categoryIds.map((category_id, position) => ({ song_id: id, category_id, position })),
        )
        .execute();
    }
  }

  for (const { id, artistId: artist_id, songIds, ...rest } of catalogue.albums) {
    const values = { ...rest, artist_id };
    await trx
      .insertInto("albums")
      .values({ id, ...values })
      .onConflict((conflict) => conflict.column("id").doUpdateSet(values))
      .execute();
    await trx.deleteFrom("album_songs").where("album_id", "=", id).execute();
    if (songIds.length > 0) {
      await trx
        .insertInto("album_songs")
        .values(songIds.map((song_id, position) => ({ album_id: id, song_id, position })))
        .execute();
    }
  }
}

/**
 * Removes what `catalogue` does not have. A song that goes also leaves the
 * favourites and playlists it was in.
 */
export async function removeOthers(
  trx: Transaction<Schema>,
  catalogue: Catalogue,
): Promise<number> {
  let removed = 0;
  // Albums first: they refer to artists.
  for (const table of ["albums", "songs", "categories", "artists"] as const) {
    const kept = new Set(catalogue[table].map((item) => item.id));
    for (const { id } of await trx.selectFrom(table).select("id").execute()) {
      if (kept.has(id)) continue;
      await trx.deleteFrom(table).where("id", "=", id).execute();
      removed += 1;
    }
  }
  return removed;
}
