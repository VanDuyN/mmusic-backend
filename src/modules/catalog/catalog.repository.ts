import { sql } from "kysely";
import type { Database } from "../../db/database.js";
import { foldText } from "../../lib/fold-text.js";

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
  artistIds: string[];
  categoryIds: string[];
}

export interface SongFilter {
  /** Part of the name of a song or of one of its artists. */
  q?: string | undefined;
  limit?: number | undefined;
  offset?: number | undefined;
}

/** Case and accents do not count. Compares every row, which is fine for thousands. */
function matches(q: string) {
  const text = foldText(q);
  // Every name contains the empty text, which is what accents alone fold to.
  if (text === "") return sql<boolean>`FALSE`;
  return sql<boolean>`(
    instr(fold_text(songs.name), ${text}) > 0
    OR EXISTS (SELECT 1 FROM song_artists JOIN artists ON artists.id = song_artists.artist_id
               WHERE song_artists.song_id = songs.id AND instr(fold_text(artists.name), ${text}) > 0)
  )`;
}

/** In the order they were added, which is how the app shows them. */
const byInsertion = sql`rowid`;

export class CatalogRepository {
  constructor(private readonly db: Database) {}

  artists(): Promise<Artist[]> {
    return this.db
      .selectFrom("artists")
      .select(["id", "name", "title", "image"])
      .orderBy(byInsertion)
      .execute();
  }

  artist(id: string): Promise<Artist | undefined> {
    return this.db
      .selectFrom("artists")
      .select(["id", "name", "title", "image"])
      .where("id", "=", id)
      .executeTakeFirst();
  }

  categories(): Promise<Category[]> {
    return this.db
      .selectFrom("categories")
      .select(["id", "name", "title", "image"])
      .orderBy(byInsertion)
      .execute();
  }

  async albums(): Promise<Album[]> {
    const rows = await this.db
      .selectFrom("albums")
      .select(["id", "name", "title", "image", "artist_id as artistId"])
      .select(
        sql<string>`(SELECT json_group_array(song_id ORDER BY position)
                     FROM album_songs WHERE album_id = albums.id)`.as("songIds"),
      )
      .select(
        sql<number>`(SELECT coalesce(sum(songs.plays), 0)
                     FROM album_songs JOIN songs ON songs.id = album_songs.song_id
                     WHERE album_id = albums.id)`.as("plays"),
      )
      .orderBy(byInsertion)
      .execute();
    return rows.map((row) => ({ ...row, songIds: JSON.parse(row.songIds) as string[] }));
  }

  songs({ q, limit, offset }: SongFilter = {}): Promise<Song[]> {
    return readSongs(
      this.selectSongs()
        .$if(q !== undefined, (query) => query.where(matches(q ?? "")))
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
      .$if(q !== undefined, (query) => query.where(matches(q ?? "")))
      .executeTakeFirstOrThrow();
    return total;
  }

  songsByArtist(artistId: string): Promise<Song[]> {
    return readSongs(
      this.selectSongs()
        .where("id", "in", (db) =>
          db.selectFrom("song_artists").select("song_id").where("artist_id", "=", artistId),
        )
        .orderBy(byInsertion),
    );
  }

  songsByCategory(categoryId: string): Promise<Song[]> {
    return readSongs(
      this.selectSongs()
        .where("id", "in", (db) =>
          db.selectFrom("song_categories").select("song_id").where("category_id", "=", categoryId),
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
      .executeTakeFirst();
    return numUpdatedRows > 0n;
  }

  async songExists(id: string): Promise<boolean> {
    const row = await this.db
      .selectFrom("songs")
      .select("id")
      .where("id", "=", id)
      .executeTakeFirst();
    return row !== undefined;
  }

  private selectSongs() {
    return this.db
      .selectFrom("songs")
      .select(["id", "name", "audio", "image", "lyrics"])
      .select([
        sql<string>`(SELECT json_group_array(artist_id ORDER BY position)
                     FROM song_artists WHERE song_id = songs.id)`.as("artistIds"),
        sql<string>`(SELECT json_group_array(category_id ORDER BY position)
                     FROM song_categories WHERE song_id = songs.id)`.as("categoryIds"),
      ]);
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
