import type { Database } from "../../db/database.js";

export class FavouritesRepository {
  constructor(private readonly db: Database) {}

  has(userId: string, songId: string): boolean {
    return (
      this.db
        .prepare("SELECT 1 FROM favourites WHERE user_id = ? AND song_id = ?")
        .get(userId, songId) !== undefined
    );
  }

  add(userId: string, songId: string): void {
    this.db
      .prepare("INSERT INTO favourites VALUES (?, ?, ?) ON CONFLICT DO NOTHING")
      .run(userId, songId, Date.now());
  }

  remove(userId: string, songId: string): void {
    this.db.prepare("DELETE FROM favourites WHERE user_id = ? AND song_id = ?").run(userId, songId);
  }

  /** Song ids, most recently added first. */
  songIds(userId: string): string[] {
    const rows = this.db
      .prepare(
        "SELECT song_id AS id FROM favourites WHERE user_id = ? ORDER BY created_at DESC, id",
      )
      .all(userId) as { id: string }[];
    return rows.map((row) => row.id);
  }
}
