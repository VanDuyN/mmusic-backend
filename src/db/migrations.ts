/**
 * One entry per schema version, applied in order. Never edit an entry that has
 * shipped: append a new one.
 */
export const migrations: string[] = [
  `CREATE TABLE users (
     id            TEXT PRIMARY KEY,
     name          TEXT NOT NULL,
     email         TEXT NOT NULL UNIQUE,
     password_hash TEXT NOT NULL,
     image         TEXT NOT NULL DEFAULT 'images/avatar-default.png',
     created_at    TEXT NOT NULL DEFAULT CURRENT_TIMESTAMP
   ) STRICT;`,

  `CREATE TABLE artists (
     id    TEXT PRIMARY KEY,
     name  TEXT NOT NULL,
     title TEXT NOT NULL DEFAULT '',
     image TEXT NOT NULL
   ) STRICT;
   CREATE TABLE categories (
     id    TEXT PRIMARY KEY,
     name  TEXT NOT NULL,
     title TEXT NOT NULL DEFAULT '',
     image TEXT NOT NULL
   ) STRICT;
   CREATE TABLE songs (
     id     TEXT PRIMARY KEY,
     name   TEXT NOT NULL,
     audio  TEXT NOT NULL,
     image  TEXT NOT NULL,
     lyrics TEXT NOT NULL DEFAULT ''
   ) STRICT;
   CREATE TABLE albums (
     id        TEXT PRIMARY KEY,
     name      TEXT NOT NULL,
     title     TEXT NOT NULL DEFAULT '',
     image     TEXT NOT NULL,
     artist_id TEXT NOT NULL REFERENCES artists (id)
   ) STRICT;
   CREATE TABLE song_artists (
     song_id   TEXT NOT NULL REFERENCES songs (id) ON DELETE CASCADE,
     artist_id TEXT NOT NULL REFERENCES artists (id) ON DELETE CASCADE,
     position  INTEGER NOT NULL,
     PRIMARY KEY (song_id, artist_id)
   ) STRICT, WITHOUT ROWID;
   CREATE INDEX song_artists_by_artist ON song_artists (artist_id);
   CREATE TABLE song_categories (
     song_id     TEXT NOT NULL REFERENCES songs (id) ON DELETE CASCADE,
     category_id TEXT NOT NULL REFERENCES categories (id) ON DELETE CASCADE,
     position    INTEGER NOT NULL,
     PRIMARY KEY (song_id, category_id)
   ) STRICT, WITHOUT ROWID;
   CREATE INDEX song_categories_by_category ON song_categories (category_id);
   CREATE TABLE album_songs (
     album_id TEXT NOT NULL REFERENCES albums (id) ON DELETE CASCADE,
     song_id  TEXT NOT NULL REFERENCES songs (id) ON DELETE CASCADE,
     position INTEGER NOT NULL,
     PRIMARY KEY (album_id, song_id)
   ) STRICT, WITHOUT ROWID;`,

  `CREATE TABLE favourites (
     user_id    TEXT NOT NULL REFERENCES users (id) ON DELETE CASCADE,
     song_id    TEXT NOT NULL REFERENCES songs (id) ON DELETE CASCADE,
     created_at INTEGER NOT NULL,
     PRIMARY KEY (user_id, song_id)
   ) STRICT, WITHOUT ROWID;`,
];
