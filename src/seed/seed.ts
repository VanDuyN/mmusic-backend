import type { Config } from "../config.js";
import type { Database } from "../db/database.js";
import { hashPassword } from "../modules/auth/passwords.js";
import { UsersRepository } from "../modules/auth/users.repository.js";
import { albums, artists, categories, mediaPaths, songs } from "./catalog.js";

export async function hasCatalog(db: Database): Promise<boolean> {
  const song = await db.selectFrom("songs").select("id").limit(1).executeTakeFirst();
  return song !== undefined;
}

/** Loads the demo catalogue. Running it again updates the demo rows and leaves others alone. */
export async function seed(db: Database, config: Pick<Config, "demoAccount">): Promise<void> {
  await db.transaction().execute(seedCatalog);

  if (config.demoAccount) {
    const { email, password } = config.demoAccount;
    const passwordHash = await hashPassword(password);
    await new UsersRepository(db).create({ name: "MMusic Demo", email, passwordHash });
  }
}

async function seedCatalog(db: Database): Promise<void> {
  for (const { id, name, title } of artists) {
    const values = { name, title, image: mediaPaths.artist(id) };
    await db
      .insertInto("artists")
      .values({ id, ...values })
      .onConflict((conflict) => conflict.column("id").doUpdateSet(values))
      .execute();
  }
  for (const { id, name, title } of categories) {
    const values = { name, title, image: mediaPaths.category(id) };
    await db
      .insertInto("categories")
      .values({ id, ...values })
      .onConflict((conflict) => conflict.column("id").doUpdateSet(values))
      .execute();
  }

  for (const { id, name, lyrics, artistIds, categoryIds } of songs) {
    const values = { name, lyrics, audio: mediaPaths.audio(id), image: mediaPaths.song(id) };
    await db
      .insertInto("songs")
      .values({ id, ...values })
      .onConflict((conflict) => conflict.column("id").doUpdateSet(values))
      .execute();

    await db.deleteFrom("song_artists").where("song_id", "=", id).execute();
    await db
      .insertInto("song_artists")
      .values(artistIds.map((artist_id, position) => ({ song_id: id, artist_id, position })))
      .execute();
    await db.deleteFrom("song_categories").where("song_id", "=", id).execute();
    await db
      .insertInto("song_categories")
      .values(categoryIds.map((category_id, position) => ({ song_id: id, category_id, position })))
      .execute();
  }

  for (const { id, name, title, artistId, songIds } of albums) {
    const values = { name, title, image: mediaPaths.album(id), artist_id: artistId };
    await db
      .insertInto("albums")
      .values({ id, ...values })
      .onConflict((conflict) => conflict.column("id").doUpdateSet(values))
      .execute();
    await db.deleteFrom("album_songs").where("album_id", "=", id).execute();
    await db
      .insertInto("album_songs")
      .values(songIds.map((song_id, position) => ({ album_id: id, song_id, position })))
      .execute();
  }
}
