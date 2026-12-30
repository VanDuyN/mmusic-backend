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

/** Nobody sings in the demo tracks: a line lasts two bars, after one bar without. */
function timed(lyrics: string, bpm: number): string {
  if (lyrics === "") return "";
  const bar = (4 * 60) / bpm;
  return lyrics
    .split("\n")
    .map((line, index) => {
      const seconds = (bar * (1 + 2 * index)).toFixed(2).padStart(5, "0");
      return `[00:${seconds}]${line}`;
    })
    .join("\n");
}

const demoCatalogue: Catalogue = {
  artists: artists.map((artist) => ({ ...artist, image: mediaPaths.artist(artist.id) })),
  categories: categories.map((category) => ({
    ...category,
    image: mediaPaths.category(category.id),
  })),
  songs: songs.map(({ tone, isNotTimed, ...song }) => ({
    ...song,
    syncedLyrics: isNotTimed ? "" : timed(song.lyrics, tone.bpm),
    audio: mediaPaths.audio(song.id),
    image: mediaPaths.song(song.id),
  })),
  albums: albums.map((album) => ({ ...album, image: mediaPaths.album(album.id) })),
};
