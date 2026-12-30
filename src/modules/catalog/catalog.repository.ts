import { sql } from "kysely";
import type { Database } from "../../db/database.js";
import { albumIsVisible, songIsVisible } from "../../db/visible.js";
import { foldText } from "../../lib/fold-text.js";
import { MAX_SEARCH_WORDS } from "./catalog.schemas.js";

export interface Artist {
  id: string;
  name: string;
  title: string;
  image: string;
}

export type Category = Artist;

export interface Album extends Artist {
  artistId: string;
  songIds: string[];
  /** How often its songs were listened to. */
  plays: number;
}

export interface Song {
  id: string;
  name: string;
  /** Path of the audio file. */
  audio: string;
  image: string;
  lyrics: string;
  /** With the time of each line, in the LRC format, or empty. */
  syncedLyrics: string;
  artistIds: string[];
  categoryIds: string[];
}

export interface SongFilter {
  /** Part of the name of a song or of one of its artists. */
  q?: string | undefined;
  limit?: number | undefined;
  offset?: number | undefined;
}

/**
 * Every word of [q] has to be in the name of the song or of one of its artists.
 * Case and accents do not count. Compares every row, which is fine for thousands;
 * each word costs another comparison of the row, so only the first few count.
 */
function matches(q: string) {
  const words = [...new Set(foldText(q).split(/\s+/).filter(Boolean))].slice(0, MAX_SEARCH_WORDS);
  // Every name contains the empty text, which is what accents alone fold to.
  if (words.length === 0) return sql<boolean>`FALSE`;
  const each = words.map(
    (word) => sql`(
      instr(fold_text(songs.name), ${word}) > 0
      OR EXISTS (SELECT 1 FROM song_artists JOIN artists ON artists.id = song_artists.artist_id
                 WHERE song_artists.song_id = songs.id AND artists.hidden = 0
                   AND instr(fold_text(artists.name), ${word}) > 0)
    )`,
  );
  return sql<boolean>`(${sql.join(each, sql` AND `)})`;
}

/** Songs whose name starts with [q] come before the others. */
function byBeginning(q: string) {
  return sql`instr(fold_text(songs.name), ${foldText(q).trim()}) = 1 DESC`;
}

/** In the order they were added, which is how the app shows them. */
const byInsertion = sql`rowid`;

/** Leaves out what an administrator hid. */
export class CatalogRepository {
  constructor(private readonly db: Database) {}

  artists(): Promise<Artist[]> {
    return this.db
      .selectFrom("artists")
      .select(["id", "name", "title", "image"])
      .where("hidden", "=", 0)
      .orderBy(byInsertion)
      .execute();
  }

  artist(id: string): Promise<Artist | undefined> {
    return this.db
      .selectFrom("artists")
      .select(["id", "name", "title", "image"])
      .where("id", "=", id)
      .where("hidden", "=", 0)
      .executeTakeFirst();
  }

  categories(): Promise<Category[]> {
    return this.db
      .selectFrom("categories")
      .select(["id", "name", "title", "image"])
      .where("hidden", "=", 0)
      .orderBy(byInsertion)
      .execute();
  }

  async albums(): Promise<Album[]> {
    const rows = await this.db
      .selectFrom("albums")
      .select(["id", "name", "title", "image", "artist_id as artistId"])
      .select(
        sql<string>`(SELECT json_group_array(song_id ORDER BY position)
                     FROM album_songs JOIN songs ON songs.id = album_songs.song_id
                     WHERE album_id = albums.id AND ${songIsVisible})`.as("songIds"),
      )
      .select(
        sql<number>`(SELECT coalesce(sum(songs.plays), 0)
                     FROM album_songs JOIN songs ON songs.id = album_songs.song_id
                     WHERE album_id = albums.id AND ${songIsVisible})`.as("plays"),
      )
      .where(albumIsVisible)
      .orderBy(byInsertion)
      .execute();
    return rows.map((row) => ({ ...row, songIds: JSON.parse(row.songIds) as string[] }));
  }

  songs({ q, limit, offset }: SongFilter = {}): Promise<Song[]> {
    return readSongs(
      this.selectSongs()
        .$if(q !== undefined, (query) =>
          query.where(matches(q ?? "")).orderBy(byBeginning(q ?? "")),
        )
        .orderBy(byInsertion)
        // SQLite has no OFFSET without LIMIT; a negative one means no limit.
        .limit(limit ?? -1)
        .offset(offset ?? 0),
    );
  }

  /** How many songs there are, or how many match [q]. */
  async countSongs(q?: string): Promise<number> {
    const { total } = await this.db
      .selectFrom("songs")
      .select((eb) => eb.fn.countAll<number>().as("total"))
      .where(songIsVisible)
      .$if(q !== undefined, (query) => query.where(matches(q ?? "")))
      .executeTakeFirstOrThrow();
    return total;
  }

  songsByArtist(artistId: string): Promise<Song[]> {
    return readSongs(
      this.selectSongs()
        .where("id", "in", (db) =>
          db
            .selectFrom("song_artists")
            .innerJoin("artists", "artists.id", "artist_id")
            .select("song_id")
            .where("artist_id", "=", artistId)
            .where("artists.hidden", "=", 0),
        )
        .orderBy(byInsertion),
    );
  }

  songsByCategory(categoryId: string): Promise<Song[]> {
    return readSongs(
      this.selectSongs()
        .where("id", "in", (db) =>
          db
            .selectFrom("song_categories")
            .innerJoin("categories", "categories.id", "category_id")
            .select("song_id")
            .where("category_id", "=", categoryId)
            .where("categories.hidden", "=", 0),
        )
        .orderBy(byInsertion),
    );
  }

  /** Songs in the order they were asked for. Unknown ids are skipped. */
  async songsByIds(ids: string[]): Promise<Song[]> {
    if (ids.length === 0) return [];
    const songs = await readSongs(this.selectSongs().where("id", "in", ids));
    const byId = new Map(songs.map((song) => [song.id, song]));
    return ids.flatMap((id) => byId.get(id) ?? []);
  }

  /** Returns false when there is no such song. */
  async addPlay(id: string): Promise<boolean> {
    const { numUpdatedRows } = await this.db
      .updateTable("songs")
      .set((eb) => ({ plays: eb("plays", "+", 1) }))
      .where("id", "=", id)
      .where(songIsVisible)
      .executeTakeFirst();
    return numUpdatedRows > 0n;
  }

  async songExists(id: string): Promise<boolean> {
    const row = await this.db
      .selectFrom("songs")
      .select("id")
      .where("id", "=", id)
      .where(songIsVisible)
      .executeTakeFirst();
    return row !== undefined;
  }

  private selectSongs() {
    return this.db
      .selectFrom("songs")
      .select(["id", "name", "audio", "image", "lyrics", "synced_lyrics as syncedLyrics"])
      .select([
        sql<string>`(SELECT json_group_array(artist_id ORDER BY position)
                     FROM song_artists JOIN artists ON artists.id = artist_id
                     WHERE song_id = songs.id AND artists.hidden = 0)`.as("artistIds"),
        sql<string>`(SELECT json_group_array(category_id ORDER BY position)
                     FROM song_categories JOIN categories ON categories.id = category_id
                     WHERE song_id = songs.id AND categories.hidden = 0)`.as("categoryIds"),
      ])
      .where(songIsVisible);
  }
}

type SongRow = Omit<Song, "artistIds" | "categoryIds"> & {
  artistIds: string;
  categoryIds: string;
};

/** SQLite hands the id lists over as JSON text. */
async function readSongs(query: { execute(): Promise<SongRow[]> }): Promise<Song[]> {
  return (await query.execute()).map((row) => ({
    ...row,
    artistIds: JSON.parse(row.artistIds) as string[],
    categoryIds: JSON.parse(row.categoryIds) as string[],
  }));
}
