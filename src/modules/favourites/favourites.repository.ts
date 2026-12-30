import { sql } from "kysely";
import type { Database } from "../../db/database.js";
import { songIsVisible } from "../../db/visible.js";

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
      .values({
        user_id: userId,
        song_id: songId,
        // Later than the newest one, also within a millisecond or when the
        // clock was set back: the list is ordered by it.
        created_at: sql<number>`max(${Date.now()}, (
          SELECT coalesce(max(created_at), 0) + 1 FROM favourites WHERE user_id = ${userId}
        ))`,
      })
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

  /** Song ids, most recently added first. Those of hidden songs are left out. */
  async songIds(userId: string): Promise<string[]> {
    const rows = await this.db
      .selectFrom("favourites")
      .innerJoin("songs", "songs.id", "song_id")
      .select("song_id")
      .where("user_id", "=", userId)
      .where(songIsVisible)
      .orderBy("created_at", "desc")
      .orderBy("song_id")
      .execute();
    return rows.map((row) => row.song_id);
  }
}
