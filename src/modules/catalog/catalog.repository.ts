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

type SongRow = Omit<SongDto, "idAtrist" | "idCastegory"> & {
  idAtrist: string;
  idCastegory: string;
};

const SELECT_SONGS = `
  SELECT s.id AS _id, s.name, s.audio AS song, s.image, s.lyrics AS lirics,
         (SELECT json_group_array(artist_id ORDER BY position)
          FROM song_artists WHERE song_id = s.id) AS idAtrist,
         (SELECT json_group_array(category_id ORDER BY position)
          FROM song_categories WHERE song_id = s.id) AS idCastegory
  FROM songs s`;

function toSong(row: unknown): SongDto {
  const song = row as SongRow;
  return {
    ...song,
    idAtrist: JSON.parse(song.idAtrist),
    idCastegory: JSON.parse(song.idCastegory),
  };
}

export class CatalogRepository {
  constructor(private readonly db: Database) {}

  artists(): ArtistDto[] {
    return this.db
      .prepare("SELECT id AS _id, name, title, image FROM artists ORDER BY rowid")
      .all() as unknown as ArtistDto[];
  }

  artist(id: string): ArtistDto | undefined {
    return this.db
      .prepare("SELECT id AS _id, name, title, image FROM artists WHERE id = ?")
      .get(id) as ArtistDto | undefined;
  }

  categories(): CategoryDto[] {
    return this.db
      .prepare("SELECT id AS _id, name, title, image FROM categories ORDER BY rowid")
      .all() as unknown as CategoryDto[];
  }

  albums(): AlbumDto[] {
    const rows = this.db
      .prepare(
        `SELECT id AS _id, name, title, image, artist_id AS idAtrist,
                (SELECT json_group_array(song_id ORDER BY position)
                 FROM album_songs WHERE album_id = albums.id) AS song
         FROM albums ORDER BY rowid`,
      )
      .all() as unknown as (Omit<AlbumDto, "song"> & { song: string })[];
    return rows.map((row) => ({ ...row, song: JSON.parse(row.song) }));
  }

  songs(): SongDto[] {
    return this.db.prepare(`${SELECT_SONGS} ORDER BY s.rowid`).all().map(toSong);
  }

  songsByArtist(artistId: string): SongDto[] {
    return this.db
      .prepare(
        `${SELECT_SONGS} WHERE s.id IN (SELECT song_id FROM song_artists WHERE artist_id = ?)
         ORDER BY s.rowid`,
      )
      .all(artistId)
      .map(toSong);
  }

  songsByCategory(categoryId: string): SongDto[] {
    return this.db
      .prepare(
        `${SELECT_SONGS} WHERE s.id IN (SELECT song_id FROM song_categories WHERE category_id = ?)
         ORDER BY s.rowid`,
      )
      .all(categoryId)
      .map(toSong);
  }

  /** Songs in the order they were asked for. Unknown ids are skipped. */
  songsByIds(ids: string[]): SongDto[] {
    return this.db
      .prepare(
        `${SELECT_SONGS} JOIN json_each(?) wanted ON wanted.value = s.id ORDER BY wanted.key`,
      )
      .all(JSON.stringify(ids))
      .map(toSong);
  }

  songExists(id: string): boolean {
    return this.db.prepare("SELECT 1 FROM songs WHERE id = ?").get(id) !== undefined;
  }
}
