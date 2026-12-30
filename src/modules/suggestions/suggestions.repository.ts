import { sql } from "kysely";
import type { Database } from "../../db/database.js";
import { songIsVisible } from "../../db/visible.js";
import type { Candidate } from "./suggest.js";

export class SuggestionsRepository {
  constructor(private readonly db: Database) {}

  /** Every song that is not hidden, in the order of the catalogue. */
  async candidates(): Promise<Candidate[]> {
    const rows = await this.db
      .selectFrom("songs")
      .select(["id", "plays"])
      .select([
        sql<string>`(SELECT json_group_array(artist_id)
                     FROM song_artists JOIN artists ON artists.id = artist_id
                     WHERE song_id = songs.id AND artists.hidden = 0)`.as("artistIds"),
        sql<string>`(SELECT json_group_array(category_id)
                     FROM song_categories JOIN categories ON categories.id = category_id
                     WHERE song_id = songs.id AND categories.hidden = 0)`.as("categoryIds"),
      ])
      .where(songIsVisible)
      .orderBy(sql`rowid`)
      .execute();
    return rows.map((row) => ({
      ...row,
      artistIds: JSON.parse(row.artistIds) as string[],
      categoryIds: JSON.parse(row.categoryIds) as string[],
    }));
  }
}
