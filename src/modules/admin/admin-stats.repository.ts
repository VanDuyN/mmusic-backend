import { type RawBuilder, sql } from "kysely";
import type { Database } from "../../db/database.js";
import type { Stats, StatsFilter } from "./admin.schemas.js";

type TopSong = Omit<Stats["mostLiked"][number], "hidden"> & { hidden: number };

export class AdminStatsRepository {
  constructor(private readonly db: Database) {}

  async stats({ days, utcOffset }: StatsFilter): Promise<Stats> {
    const counted = (table: string) =>
      sql`(SELECT json_object('total', count(*), 'hidden', coalesce(sum(hidden), 0))
           FROM ${sql.table(table)})`;
    const { rows } = await sql<Record<string, string>>`SELECT
      ${counted("songs")} AS songs,
      ${counted("artists")} AS artists,
      ${counted("albums")} AS albums,
      ${counted("categories")} AS categories,
      (SELECT json_object('total', count(*), 'locked', coalesce(sum(locked), 0)) FROM users) AS users,
      (SELECT coalesce(sum(plays), 0) FROM songs) AS plays,
      (SELECT count(*) FROM favourites) AS favourites,
      (SELECT count(*) FROM playlists) AS playlists`.execute(this.db);
    // Every value is JSON: the numbers are, too.
    const totals = Object.fromEntries(
      Object.entries(rows[0] ?? {}).map(([key, value]) => [key, JSON.parse(value)]),
    ) as Omit<Stats, "mostLiked" | "mostPlayed" | "signUps">;
    return {
      ...totals,
      mostLiked: await this.topSongs(sql.ref("favourites")),
      mostPlayed: await this.topSongs(sql.ref("plays")),
      signUps: await this.signUps(days, `${utcOffset} minutes`),
    };
  }

  private async topSongs(measure: RawBuilder<unknown>): Promise<Stats["mostLiked"]> {
    const { rows } = await sql<TopSong>`SELECT * FROM (
        SELECT id, name, image, hidden, plays,
               (SELECT count(*) FROM favourites WHERE song_id = songs.id) AS favourites
        FROM songs)
      WHERE ${measure} > 0 ORDER BY ${measure} DESC, fold_text(name) LIMIT 10`.execute(this.db);
    return rows.map((row) => ({ ...row, hidden: row.hidden === 1 }));
  }

  /** Days without a new account are in it as well, with 0. */
  private async signUps(days: number, offset: string): Promise<Stats["signUps"]> {
    const { rows } = await sql<{ day: string; count: number }>`
      WITH RECURSIVE days (day, back) AS (
        SELECT date('now', ${offset}), 0
        UNION ALL SELECT date(day, '-1 day'), back + 1 FROM days WHERE back + 1 < ${days}
      ), made AS (
        SELECT date(created_at, ${offset}) AS day, count(*) AS count FROM users GROUP BY 1
      )
      SELECT days.day, coalesce(made.count, 0) AS count
      FROM days LEFT JOIN made ON made.day = days.day ORDER BY days.day`.execute(this.db);
    return rows;
  }
}
