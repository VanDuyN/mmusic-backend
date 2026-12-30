import { type Kysely, sql } from "kysely";
import type { Migration } from "kysely/migration";

/**
 * Applied in the order of their names. Never edit an entry that is on `main`:
 * add the next one, and update `schema.ts` with it.
 *
 * The first three say IF NOT EXISTS because databases made before Kysely was
 * introduced have these tables already.
 */
export const migrations: Record<string, Migration> = {
  "001_users": statements(
    `CREATE TABLE IF NOT EXISTS users (
       id            TEXT PRIMARY KEY,
       name          TEXT NOT NULL,
       email         TEXT NOT NULL UNIQUE,
       password_hash TEXT NOT NULL,
       image         TEXT NOT NULL DEFAULT 'images/avatar-default.png',
       created_at    TEXT NOT NULL DEFAULT CURRENT_TIMESTAMP
     ) STRICT`,
  ),
  "002_catalogue": statements(
    `CREATE TABLE IF NOT EXISTS artists (
       id    TEXT PRIMARY KEY,
       name  TEXT NOT NULL,
       title TEXT NOT NULL DEFAULT '',
       image TEXT NOT NULL
     ) STRICT`,
    `CREATE TABLE IF NOT EXISTS categories (
       id    TEXT PRIMARY KEY,
       name  TEXT NOT NULL,
       title TEXT NOT NULL DEFAULT '',
       image TEXT NOT NULL
     ) STRICT`,
    `CREATE TABLE IF NOT EXISTS songs (
       id     TEXT PRIMARY KEY,
       name   TEXT NOT NULL,
       audio  TEXT NOT NULL,
       image  TEXT NOT NULL,
       lyrics TEXT NOT NULL DEFAULT ''
     ) STRICT`,
    `CREATE TABLE IF NOT EXISTS albums (
       id        TEXT PRIMARY KEY,
       name      TEXT NOT NULL,
       title     TEXT NOT NULL DEFAULT '',
       image     TEXT NOT NULL,
       artist_id TEXT NOT NULL REFERENCES artists (id)
     ) STRICT`,
    `CREATE TABLE IF NOT EXISTS song_artists (
       song_id   TEXT NOT NULL REFERENCES songs (id) ON DELETE CASCADE,
       artist_id TEXT NOT NULL REFERENCES artists (id) ON DELETE CASCADE,
       position  INTEGER NOT NULL,
       PRIMARY KEY (song_id, artist_id)
     ) STRICT, WITHOUT ROWID`,
    `CREATE INDEX IF NOT EXISTS song_artists_by_artist ON song_artists (artist_id)`,
    `CREATE TABLE IF NOT EXISTS song_categories (
       song_id     TEXT NOT NULL REFERENCES songs (id) ON DELETE CASCADE,
       category_id TEXT NOT NULL REFERENCES categories (id) ON DELETE CASCADE,
       position    INTEGER NOT NULL,
       PRIMARY KEY (song_id, category_id)
     ) STRICT, WITHOUT ROWID`,
    `CREATE INDEX IF NOT EXISTS song_categories_by_category ON song_categories (category_id)`,
    `CREATE TABLE IF NOT EXISTS album_songs (
       album_id TEXT NOT NULL REFERENCES albums (id) ON DELETE CASCADE,
       song_id  TEXT NOT NULL REFERENCES songs (id) ON DELETE CASCADE,
       position INTEGER NOT NULL,
       PRIMARY KEY (album_id, song_id)
     ) STRICT, WITHOUT ROWID`,
  ),
  "003_favourites": statements(
    `CREATE TABLE IF NOT EXISTS favourites (
       user_id    TEXT NOT NULL REFERENCES users (id) ON DELETE CASCADE,
       song_id    TEXT NOT NULL REFERENCES songs (id) ON DELETE CASCADE,
       created_at INTEGER NOT NULL,
       PRIMARY KEY (user_id, song_id)
     ) STRICT, WITHOUT ROWID`,
  ),
  "004_sessions": statements(
    `CREATE TABLE sessions (
       id         TEXT PRIMARY KEY,
       user_id    TEXT NOT NULL REFERENCES users (id) ON DELETE CASCADE,
       expires_at INTEGER NOT NULL
     ) STRICT, WITHOUT ROWID`,
    `CREATE INDEX sessions_by_user ON sessions (user_id)`,
  ),
  "005_playlists": statements(
    `CREATE TABLE playlists (
       id         TEXT PRIMARY KEY,
       user_id    TEXT NOT NULL REFERENCES users (id) ON DELETE CASCADE,
       name       TEXT NOT NULL,
       created_at INTEGER NOT NULL
     ) STRICT, WITHOUT ROWID`,
    `CREATE INDEX playlists_by_user ON playlists (user_id, created_at)`,
    `CREATE TABLE playlist_songs (
       playlist_id TEXT NOT NULL REFERENCES playlists (id) ON DELETE CASCADE,
       song_id     TEXT NOT NULL REFERENCES songs (id) ON DELETE CASCADE,
       position    INTEGER NOT NULL,
       PRIMARY KEY (playlist_id, song_id)
     ) STRICT, WITHOUT ROWID`,
  ),
  // Deleting a song looks for its rows in each of these.
  "006_rows_by_song": statements(
    `CREATE INDEX favourites_by_song ON favourites (song_id)`,
    `CREATE INDEX playlist_songs_by_song ON playlist_songs (song_id)`,
    `CREATE INDEX album_songs_by_song ON album_songs (song_id)`,
  ),
  "007_plays": statements(`ALTER TABLE songs ADD COLUMN plays INTEGER NOT NULL DEFAULT 0`),
  "008_admin": statements(
    `ALTER TABLE users ADD COLUMN role TEXT NOT NULL DEFAULT 'user'
       CHECK (role IN ('user', 'admin'))`,
    `ALTER TABLE users ADD COLUMN locked INTEGER NOT NULL DEFAULT 0 CHECK (locked IN (0, 1))`,
    ...["artists", "categories", "songs", "albums"].map(
      (table) =>
        `ALTER TABLE ${table} ADD COLUMN hidden INTEGER NOT NULL DEFAULT 0 CHECK (hidden IN (0, 1))`,
    ),
  ),
  "009_history": statements(
    `CREATE TABLE history (
       user_id   TEXT NOT NULL REFERENCES users (id) ON DELETE CASCADE,
       song_id   TEXT NOT NULL REFERENCES songs (id) ON DELETE CASCADE,
       played_at INTEGER NOT NULL,
       PRIMARY KEY (user_id, song_id)
     ) STRICT, WITHOUT ROWID`,
    `CREATE INDEX history_by_song ON history (song_id)`,
    `ALTER TABLE users ADD COLUMN history_cleared_at INTEGER NOT NULL DEFAULT 0`,
  ),
  "010_shared_playlists": statements(
    `ALTER TABLE playlists ADD COLUMN share_code TEXT`,
    `CREATE UNIQUE INDEX playlists_by_share_code ON playlists (share_code)`,
  ),
  "011_synced_lyrics": statements(
    `ALTER TABLE songs ADD COLUMN synced_lyrics TEXT NOT NULL DEFAULT ''`,
  ),
};

function statements(...ddl: string[]): Migration {
  return {
    async up(db: Kysely<unknown>) {
      for (const statement of ddl) await sql.raw(statement).execute(db);
    },
  };
}
