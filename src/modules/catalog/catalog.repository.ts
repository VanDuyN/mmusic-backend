import { sql } from "kysely";
import type { Database } from "../../db/database.js";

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
      .orderBy(byInsertion)
      .execute();
    return rows.map((row) => ({ ...row, songIds: JSON.parse(row.songIds) as string[] }));
  }

  songs(): Promise<Song[]> {
    return readSongs(this.selectSongs().orderBy(byInsertion));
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
