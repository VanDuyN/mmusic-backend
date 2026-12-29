import type { Database } from "../../db/database.js";

export class FavouritesRepository {
  constructor(private readonly db: Database) {}

  async has(userId: string, songId: string): Promise<boolean> {
    const row = await this.db
      .selectFrom("favourites")
      .select("song_id")
      .where("user_id", "=", userId)
      .where("song_id", "=", songId)
      .executeTakeFirst();
    return row !== undefined;
  }

  async add(userId: string, songId: string): Promise<void> {
    await this.db
      .insertInto("favourites")
      .values({ user_id: userId, song_id: songId, created_at: Date.now() })
      .onConflict((conflict) => conflict.doNothing())
      .execute();
  }

  async remove(userId: string, songId: string): Promise<void> {
    await this.db
      .deleteFrom("favourites")
      .where("user_id", "=", userId)
      .where("song_id", "=", songId)
      .execute();
  }

  /** Song ids, most recently added first. */
  async songIds(userId: string): Promise<string[]> {
    const rows = await this.db
      .selectFrom("favourites")
      .select("song_id")
      .where("user_id", "=", userId)
      .orderBy("created_at", "desc")
      .orderBy("song_id")
      .execute();
    return rows.map((row) => row.song_id);
  }
}
