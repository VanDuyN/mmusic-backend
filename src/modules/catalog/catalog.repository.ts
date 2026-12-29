import { sql } from "kysely";
import type { Database } from "../../db/database.js";

// Field names, misspellings included, are the ones the app parses. Changing one
// here breaks installed copies of the app.

export interface ArtistDto {
  _id: string;
  name: string;
  title: string;
  image: string;
}

export type CategoryDto = ArtistDto;

export interface AlbumDto extends ArtistDto {
  song: string[];
  idAtrist: string;
}

export interface SongDto {
  _id: string;
  name: string;
  idAtrist: string[];
  idCastegory: string[];
  /** Path of the audio file. */
  song: string;
  image: string;
  lirics: string;
}

/** In the order they were added, which is how the app shows them. */
const byInsertion = sql`rowid`;

export class CatalogRepository {
  constructor(private readonly db: Database) {}

  artists(): Promise<ArtistDto[]> {
    return this.db
      .selectFrom("artists")
      .select(["id as _id", "name", "title", "image"])
      .orderBy(byInsertion)
      .execute();
  }

  artist(id: string): Promise<ArtistDto | undefined> {
    return this.db
      .selectFrom("artists")
      .select(["id as _id", "name", "title", "image"])
      .where("id", "=", id)
      .executeTakeFirst();
  }

  categories(): Promise<CategoryDto[]> {
    return this.db
      .selectFrom("categories")
      .select(["id as _id", "name", "title", "image"])
      .orderBy(byInsertion)
      .execute();
  }

  async albums(): Promise<AlbumDto[]> {
    const rows = await this.db
      .selectFrom("albums")
      .select(["id as _id", "name", "title", "image", "artist_id as idAtrist"])
      .select(
        sql<string>`(SELECT json_group_array(song_id ORDER BY position)
                     FROM album_songs WHERE album_id = albums.id)`.as("song"),
      )
      .orderBy(byInsertion)
      .execute();
    return rows.map((row) => ({ ...row, song: JSON.parse(row.song) as string[] }));
  }

  songs(): Promise<SongDto[]> {
    return readSongs(this.selectSongs().orderBy(byInsertion));
  }

  songsByArtist(artistId: string): Promise<SongDto[]> {
    return readSongs(
      this.selectSongs()
        .where("id", "in", (db) =>
          db.selectFrom("song_artists").select("song_id").where("artist_id", "=", artistId),
        )
        .orderBy(byInsertion),
    );
  }

  songsByCategory(categoryId: string): Promise<SongDto[]> {
    return readSongs(
      this.selectSongs()
        .where("id", "in", (db) =>
          db.selectFrom("song_categories").select("song_id").where("category_id", "=", categoryId),
        )
        .orderBy(byInsertion),
    );
  }

  /** Songs in the order they were asked for. Unknown ids are skipped. */
  async songsByIds(ids: string[]): Promise<SongDto[]> {
    if (ids.length === 0) return [];
    const songs = await readSongs(this.selectSongs().where("id", "in", ids));
    const byId = new Map(songs.map((song) => [song._id, song]));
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
      .select(["id as _id", "name", "audio as song", "image", "lyrics as lirics"])
      .select([
        sql<string>`(SELECT json_group_array(artist_id ORDER BY position)
                     FROM song_artists WHERE song_id = songs.id)`.as("idAtrist"),
        sql<string>`(SELECT json_group_array(category_id ORDER BY position)
                     FROM song_categories WHERE song_id = songs.id)`.as("idCastegory"),
      ]);
  }
}

type SongRow = Omit<SongDto, "idAtrist" | "idCastegory"> & {
  idAtrist: string;
  idCastegory: string;
};

/** SQLite hands the id lists over as JSON text. */
async function readSongs(query: { execute(): Promise<SongRow[]> }): Promise<SongDto[]> {
  return (await query.execute()).map((row) => ({
    ...row,
    idAtrist: JSON.parse(row.idAtrist) as string[],
    idCastegory: JSON.parse(row.idCastegory) as string[],
  }));
}
