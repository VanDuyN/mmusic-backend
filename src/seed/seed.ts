import type { Config } from "../config.js";
import { type Database, transaction } from "../db/database.js";
import { hashPassword } from "../modules/auth/passwords.js";
import { UsersRepository } from "../modules/auth/users.repository.js";
import { albums, artists, categories, mediaPaths, songs } from "./catalog.js";

export function hasCatalog(db: Database): boolean {
  return db.prepare("SELECT 1 FROM songs LIMIT 1").get() !== undefined;
}

/** Loads the demo catalogue. Running it again updates the demo rows and leaves others alone. */
export async function seed(db: Database, config: Pick<Config, "demoAccount">): Promise<void> {
  transaction(db, () => seedCatalog(db));

  if (config.demoAccount) {
    const { email, password } = config.demoAccount;
    const passwordHash = await hashPassword(password);
    new UsersRepository(db).create({ name: "MMusic Demo", email, passwordHash });
  }
}

function seedCatalog(db: Database): void {
  for (const table of ["artists", "categories"] as const) {
    const upsert = db.prepare(
      `INSERT INTO ${table} (id, name, title, image) VALUES (?, ?, ?, ?)
       ON CONFLICT (id) DO UPDATE
       SET name = excluded.name, title = excluded.title, image = excluded.image`,
    );
    const rows = table === "artists" ? artists : categories;
    const image = table === "artists" ? mediaPaths.artist : mediaPaths.category;
    for (const row of rows) upsert.run(row.id, row.name, row.title, image(row.id));
  }

  const upsertSong = db.prepare(
    `INSERT INTO songs (id, name, audio, image, lyrics) VALUES (?, ?, ?, ?, ?)
     ON CONFLICT (id) DO UPDATE
     SET name = excluded.name, audio = excluded.audio, image = excluded.image,
         lyrics = excluded.lyrics`,
  );
  const clearArtists = db.prepare("DELETE FROM song_artists WHERE song_id = ?");
  const addArtist = db.prepare("INSERT INTO song_artists VALUES (?, ?, ?)");
  const clearCategories = db.prepare("DELETE FROM song_categories WHERE song_id = ?");
  const addCategory = db.prepare("INSERT INTO song_categories VALUES (?, ?, ?)");
  for (const { id, name, lyrics, artistIds, categoryIds } of songs) {
    upsertSong.run(id, name, mediaPaths.audio(id), mediaPaths.song(id), lyrics);
    clearArtists.run(id);
    artistIds.forEach((artistId, position) => {
      addArtist.run(id, artistId, position);
    });
    clearCategories.run(id);
    categoryIds.forEach((categoryId, position) => {
      addCategory.run(id, categoryId, position);
    });
  }

  const upsertAlbum = db.prepare(
    `INSERT INTO albums (id, name, title, image, artist_id) VALUES (?, ?, ?, ?, ?)
     ON CONFLICT (id) DO UPDATE
     SET name = excluded.name, title = excluded.title, image = excluded.image,
         artist_id = excluded.artist_id`,
  );
  const clearSongs = db.prepare("DELETE FROM album_songs WHERE album_id = ?");
  const addSong = db.prepare("INSERT INTO album_songs VALUES (?, ?, ?)");
  for (const { id, name, title, artistId, songIds } of albums) {
    upsertAlbum.run(id, name, title, mediaPaths.album(id), artistId);
    clearSongs.run(id);
    songIds.forEach((songId, position) => {
      addSong.run(id, songId, position);
    });
  }
}
