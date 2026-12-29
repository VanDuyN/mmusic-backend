import type { Config } from "../config.js";
import type { Database } from "../db/database.js";
import { hashPassword } from "../modules/auth/passwords.js";
import { UsersRepository } from "../modules/auth/users.repository.js";
import { albums, artists, categories, mediaPaths, songs } from "./catalog.js";
import { type Catalogue, writeCatalogue } from "./catalogue.js";

export async function hasCatalog(db: Database): Promise<boolean> {
  const song = await db.selectFrom("songs").select("id").limit(1).executeTakeFirst();
  return song !== undefined;
}

/** Loads the demo catalogue. Running it again updates the demo rows and leaves others alone. */
export async function seed(db: Database, config: Pick<Config, "demoAccount">): Promise<void> {
  await db.transaction().execute((trx) => writeCatalogue(trx, demoCatalogue));

  if (config.demoAccount) {
    const { email, password } = config.demoAccount;
    const passwordHash = await hashPassword(password);
    await new UsersRepository(db).create({ name: "MMusic Demo", email, passwordHash });
  }
}

const demoCatalogue: Catalogue = {
  artists: artists.map((artist) => ({ ...artist, image: mediaPaths.artist(artist.id) })),
  categories: categories.map((category) => ({
    ...category,
    image: mediaPaths.category(category.id),
  })),
  songs: songs.map(({ tone: _, ...song }) => ({
    ...song,
    audio: mediaPaths.audio(song.id),
    image: mediaPaths.song(song.id),
  })),
  albums: albums.map((album) => ({ ...album, image: mediaPaths.album(album.id) })),
};
