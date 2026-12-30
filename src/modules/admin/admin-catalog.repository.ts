import { randomUUID } from "node:crypto";
import { type RawBuilder, sql, type Transaction } from "kysely";
import type { Database } from "../../db/database.js";
import type { Schema } from "../../db/schema.js";
import { foldText } from "../../lib/fold-text.js";
import type {
  AdminAlbum,
  AdminArtist,
  AdminCategory,
  AdminSong,
  AlbumFilter,
  AlbumInput,
  DescribedFilter,
  DescribedInput,
  Reference,
  SongFilter,
  SongInput,
} from "./admin.schemas.js";

export type Kind = "artists" | "categories" | "songs" | "albums";
export interface Page<T> {
  data: T[];
  total: number;
}

type Condition = RawBuilder<unknown>;

/** The catalogue with what is hidden, unlike `CatalogRepository`. */
export class AdminCatalogRepository {
  constructor(private readonly db: Database) {}

  artists(filter: DescribedFilter): Promise<Page<AdminArtist>> {
    return this.page(
      "artists",
      artistColumns,
      filter,
      common("artists", filter),
      asDescribed<AdminArtist>,
    );
  }

  categories(filter: DescribedFilter): Promise<Page<AdminCategory>> {
    const conditions = common("categories", filter);
    return this.page("categories", categoryColumns, filter, conditions, asDescribed<AdminCategory>);
  }

  songs(filter: SongFilter): Promise<Page<AdminSong>> {
    const { q, artistId, categoryId, visibility } = filter;
    const conditions = common("songs", { visibility });
    if (q) {
      conditions.push(sql`(${contains("songs", q)} OR EXISTS (
        SELECT 1 FROM song_artists JOIN artists ON artists.id = artist_id
        WHERE song_id = songs.id AND ${contains("artists", q)}))`);
    }
    if (artistId) {
      conditions.push(
        sql`songs.id IN (SELECT song_id FROM song_artists WHERE artist_id = ${artistId})`,
      );
    }
    if (categoryId) {
      conditions.push(
        sql`songs.id IN (SELECT song_id FROM song_categories WHERE category_id = ${categoryId})`,
      );
    }
    return this.page("songs", songColumns, filter, conditions, asSong);
  }

  albums(filter: AlbumFilter): Promise<Page<AdminAlbum>> {
    const conditions = common("albums", { visibility: filter.visibility });
    if (filter.q) {
      conditions.push(sql`(${contains("albums", filter.q)} OR EXISTS (
        SELECT 1 FROM artists WHERE id = albums.artist_id AND ${contains("artists", filter.q)}))`);
    }
    if (filter.artistId) conditions.push(sql`albums.artist_id = ${filter.artistId}`);
    return this.page("albums", albumColumns, filter, conditions, asAlbum);
  }

  artist = (id: string) => this.one("artists", artistColumns, id, asDescribed<AdminArtist>);
  category = (id: string) =>
    this.one("categories", categoryColumns, id, asDescribed<AdminCategory>);
  song = (id: string) => this.one("songs", songColumns, id, asSong);
  album = (id: string) => this.one("albums", albumColumns, id, asAlbum);

  /** Writes a new row without an `id`. Returns undefined when `id` is gone. */
  saveDescribed(
    table: "artists" | "categories",
    { hidden, ...values }: DescribedInput,
    id?: string,
  ): Promise<string | undefined> {
    return save(this.db, table, { ...values, hidden: Number(hidden) }, id);
  }

  saveSong(input: SongInput, id?: string): Promise<string | undefined> {
    const { artistIds, categoryIds, hidden, syncedLyrics, ...rest } = input;
    const values = {
      ...rest,
      hidden: Number(hidden),
      ...(syncedLyrics !== undefined && { synced_lyrics: syncedLyrics }),
    };
    return this.db.transaction().execute(async (trx) => {
      const saved = await save(trx, "songs", values, id);
      if (!saved) return undefined;
      await trx.deleteFrom("song_artists").where("song_id", "=", saved).execute();
      await trx.deleteFrom("song_categories").where("song_id", "=", saved).execute();
      for (const [position, artist_id] of artistIds.entries()) {
        await trx
          .insertInto("song_artists")
          .values({ song_id: saved, artist_id, position })
          .execute();
      }
      for (const [position, category_id] of categoryIds.entries()) {
        await trx
          .insertInto("song_categories")
          .values({ song_id: saved, category_id, position })
          .execute();
      }
      return saved;
    });
  }

  saveAlbum(input: AlbumInput, id?: string): Promise<string | undefined> {
    const { songIds, artistId: artist_id, hidden, ...values } = input;
    return this.db.transaction().execute(async (trx) => {
      const row = { ...values, artist_id, hidden: Number(hidden) };
      const saved = await save(trx, "albums", row, id);
      if (!saved) return undefined;
      await trx.deleteFrom("album_songs").where("album_id", "=", saved).execute();
      for (const [position, song_id] of songIds.entries()) {
        await trx
          .insertInto("album_songs")
          .values({ album_id: saved, song_id, position })
          .execute();
      }
      return saved;
    });
  }

  /** Returns false when there is no such row. */
  async setHidden(table: Kind, id: string, hidden: boolean): Promise<boolean> {
    const { numAffectedRows } = await sql`
      UPDATE ${sql.table(table)} SET hidden = ${Number(hidden)} WHERE id = ${id}`.execute(this.db);
    return numAffectedRows === 1n;
  }

  /** A deleted song also leaves the albums, favourites and playlists it was in. */
  async remove(table: Kind, id: string): Promise<void> {
    await sql`DELETE FROM ${sql.table(table)} WHERE id = ${id}`.execute(this.db);
  }

  /**
   * Deletes the artist unless something would be left without one. Returns what
   * is in the way: the albums, and the songs of nobody else.
   */
  removeArtist(id: string): Promise<{ albums: number; songs: number }> {
    return this.db.transaction().execute(async (trx) => {
      const { rows } = await sql<{ albums: number; songs: number }>`SELECT
        (SELECT count(*) FROM albums WHERE artist_id = ${id}) AS albums,
        (SELECT count(*) FROM song_artists AS own WHERE artist_id = ${id} AND NOT EXISTS (
           SELECT 1 FROM song_artists WHERE song_id = own.song_id AND artist_id <> ${id}
         )) AS songs`.execute(trx);
      const { albums = 0, songs = 0 } = rows[0] ?? {};
      if (albums + songs === 0) await trx.deleteFrom("artists").where("id", "=", id).execute();
      return { albums, songs };
    });
  }

  /** Which of `ids` do not exist. */
  async missing(table: Kind, ids: string[]): Promise<string[]> {
    const { rows } = await sql<{ id: string }>`
      SELECT value AS id FROM json_each(${JSON.stringify(ids)})
      WHERE value NOT IN (SELECT id FROM ${sql.table(table)})`.execute(this.db);
    return rows.map((row) => row.id);
  }

  /** Whether any item still has this file. */
  async usesFile(path: string): Promise<boolean> {
    const { rows } = await sql`
      SELECT 1 FROM songs WHERE audio = ${path} OR image = ${path}
      UNION ALL SELECT 1 FROM artists WHERE image = ${path}
      UNION ALL SELECT 1 FROM albums WHERE image = ${path}
      UNION ALL SELECT 1 FROM categories WHERE image = ${path}
      LIMIT 1`.execute(this.db);
    return rows.length > 0;
  }

  private async page<Row, T>(
    table: Kind,
    columns: Condition,
    { sort, limit, offset }: { sort: keyof typeof orders; limit: number; offset: number },
    conditions: Condition[],
    read: (row: Row) => T,
  ): Promise<Page<T>> {
    const from = sql`FROM ${sql.table(table)}
      WHERE ${sql.join([sql`TRUE`, ...conditions], sql` AND `)}`;
    const { rows } = await sql<Row>`
      SELECT ${columns} ${from} ORDER BY ${orders[sort]}, ${sql.table(table)}.rowid DESC
      LIMIT ${limit} OFFSET ${offset}`.execute(this.db);
    const count = await sql<{ total: number }>`SELECT count(*) AS total ${from}`.execute(this.db);
    return { data: rows.map(read), total: count.rows[0]?.total ?? 0 };
  }

  private async one<Row, T>(
    table: Kind,
    columns: Condition,
    id: string,
    read: (row: Row) => T,
  ): Promise<T | undefined> {
    const { rows } = await sql<Row>`
      SELECT ${columns} FROM ${sql.table(table)} WHERE id = ${id}`.execute(this.db);
    return rows[0] && read(rows[0]);
  }
}

/** By the names of columns in the answer. */
const orders = {
  newest: sql`1 = 1`,
  name: sql`fold_text(name)`,
  plays: sql`plays DESC`,
  favourites: sql`favourites DESC`,
};

const references = (from: Condition) => sql`(
  SELECT json_group_array(json_object('id', id, 'name', name, 'hidden', hidden) ORDER BY position)
  FROM ${from})`;

const categoryColumns = sql`id, name, title, image, hidden,
  (SELECT count(*) FROM song_categories WHERE category_id = categories.id) AS songs`;

const artistColumns = sql`id, name, title, image, hidden,
  (SELECT count(*) FROM song_artists WHERE artist_id = artists.id) AS songs,
  (SELECT count(*) FROM albums WHERE artist_id = artists.id) AS albums`;

const songColumns = sql`id, name, audio, image, lyrics, synced_lyrics AS syncedLyrics,
  hidden, plays,
  (SELECT count(*) FROM favourites WHERE song_id = songs.id) AS favourites,
  ${references(sql`song_artists JOIN artists ON artists.id = artist_id
    WHERE song_id = songs.id`)} AS artists,
  ${references(sql`song_categories JOIN categories ON categories.id = category_id
    WHERE song_id = songs.id`)} AS categories`;

const albumColumns = sql`id, name, title, image, hidden,
  (SELECT json_object('id', id, 'name', name, 'hidden', hidden)
   FROM artists WHERE id = albums.artist_id) AS artist,
  ${references(sql`album_songs JOIN songs ON songs.id = song_id
    WHERE album_id = albums.id`)} AS songs,
  (SELECT coalesce(sum(plays), 0) FROM album_songs JOIN songs ON songs.id = song_id
   WHERE album_id = albums.id) AS plays`;

/** Case and accents do not count. */
function contains(table: Kind, q: string): Condition {
  return sql`instr(fold_text(${sql.ref(`${table}.name`)}), ${foldText(q)}) > 0`;
}

function common(
  table: Kind,
  { q, visibility }: { q?: string | undefined; visibility: DescribedFilter["visibility"] },
): Condition[] {
  const conditions: Condition[] = [];
  if (q) conditions.push(contains(table, q));
  if (visibility !== "all") {
    conditions.push(sql`${sql.ref(`${table}.hidden`)} = ${visibility === "hidden" ? 1 : 0}`);
  }
  return conditions;
}

async function save(
  db: Database | Transaction<Schema>,
  table: Kind,
  values: Record<string, string | number>,
  id: string | undefined,
): Promise<string | undefined> {
  const entries = Object.entries(values);
  if (id === undefined) {
    const created = randomUUID();
    const columns = ["id", ...entries.map(([column]) => column)].map((name) => sql.ref(name));
    const row = [created, ...entries.map(([, value]) => value)];
    await sql`INSERT INTO ${sql.table(table)} (${sql.join(columns)})
      VALUES (${sql.join(row)})`.execute(db);
    return created;
  }
  const changes = entries.map(([column, value]) => sql`${sql.ref(column)} = ${value}`);
  const { numAffectedRows } = await sql`
    UPDATE ${sql.table(table)} SET ${sql.join(changes)} WHERE id = ${id}`.execute(db);
  return numAffectedRows === 1n ? id : undefined;
}

// SQLite has neither booleans nor lists: 0 and 1, and JSON as text.
type FromSqlite<T> = {
  [Key in keyof T]: T[Key] extends boolean ? number : T[Key] extends object ? string : T[Key];
};

const asDescribed = <T extends AdminCategory>(row: FromSqlite<T>): T =>
  ({ ...row, hidden: row.hidden === 1 }) as unknown as T;

const asReference = (row: FromSqlite<Reference>): Reference => ({
  ...row,
  hidden: row.hidden === 1,
});
const asReferences = (json: string) =>
  (JSON.parse(json) as FromSqlite<Reference>[]).map(asReference);

const asSong = (row: FromSqlite<AdminSong>): AdminSong => ({
  ...row,
  hidden: row.hidden === 1,
  artists: asReferences(row.artists),
  categories: asReferences(row.categories),
});

const asAlbum = (row: FromSqlite<AdminAlbum>): AdminAlbum => ({
  ...row,
  hidden: row.hidden === 1,
  artist: asReference(JSON.parse(row.artist)),
  songs: asReferences(row.songs),
});
