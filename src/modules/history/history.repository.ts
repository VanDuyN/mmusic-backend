import { sql } from "kysely";
import type { Database } from "../../db/database.js";
import { songIsVisible } from "../../db/visible.js";

export interface HistoryEntry {
  id: string;
  /** In milliseconds. */
  playedAt: number;
}

export interface History {
  /** The latest first. */
  entries: HistoryEntry[];
  clearedAt: number;
}

export class HistoryRepository {
  constructor(private readonly db: Database) {}

  /**
   * Adds what a device knows to what is stored: of each time the later one wins,
   * so the order in which devices report does not matter, nor does a repeat.
   * Keeps the `limit` latest songs.
   */
  async merge(userId: string, { entries, clearedAt }: History, limit: number): Promise<void> {
    await this.db.transaction().execute(async (trx) => {
      const user = await trx
        .updateTable("users")
        .set({ history_cleared_at: sql`max(history_cleared_at, ${clearedAt})` })
        .where("id", "=", userId)
        .returning("history_cleared_at as clearedAt")
        .executeTakeFirst();
      // The account was deleted in the meantime.
      if (!user) return;
      for (const { id, playedAt } of entries) {
        if (playedAt <= user.clearedAt) continue;
        await trx
          .insertInto("history")
          .columns(["user_id", "song_id", "played_at"])
          // A song that was deleted since is not in the table, and is skipped.
          .expression((eb) =>
            eb
              .selectFrom("songs")
              .select([
                sql<string>`${userId}`.as("user_id"),
                "id",
                sql<number>`${playedAt}`.as("played_at"),
              ])
              .where("id", "=", id),
          )
          .onConflict((conflict) =>
            conflict
              .columns(["user_id", "song_id"])
              .doUpdateSet({ played_at: sql`max(played_at, excluded.played_at)` }),
          )
          .execute();
      }
      await trx
        .deleteFrom("history")
        .where("user_id", "=", userId)
        .where((eb) =>
          eb.or([
            eb("played_at", "<=", user.clearedAt),
            eb("song_id", "not in", latest(trx, userId).select("song_id").limit(limit)),
          ]),
        )
        .execute();
    });
  }

  /** Without the hidden songs, which are back when they are shown again. */
  async read(userId: string): Promise<History> {
    const entries = await latest(this.db, userId)
      .innerJoin("songs", "songs.id", "song_id")
      .select(["song_id as id", "played_at as playedAt"])
      .where(songIsVisible)
      .execute();
    const user = await this.db
      .selectFrom("users")
      .select("history_cleared_at as clearedAt")
      .where("id", "=", userId)
      .executeTakeFirst();
    return { entries, clearedAt: user?.clearedAt ?? 0 };
  }
}

function latest(db: Database, userId: string) {
  return db
    .selectFrom("history")
    .where("user_id", "=", userId)
    .orderBy("played_at", "desc")
    .orderBy("song_id");
}
