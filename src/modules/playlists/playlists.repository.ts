import { randomUUID } from "node:crypto";
import { sql } from "kysely";
import type { Database } from "../../db/database.js";
import { songIsVisible } from "../../db/visible.js";

export interface Playlist {
  _id: string;
  name: string;
  songs: string[];
  shareCode: string | null;
}

/** What somebody with the link sees: nothing about the owner. */
export type SharedPlaylist = Pick<Playlist, "name" | "songs">;

/**
 * Every call names the owner, so nobody reaches the playlists of another, except
 * with the code of a playlist that its owner has shared. A song
 * that was hidden keeps its place, but is not in the answers.
 */
export class PlaylistsRepository {
  constructor(private readonly db: Database) {}

  /** The newest first. */
  async all(userId: string): Promise<Playlist[]> {
    const playlists = await this.db
      .selectFrom("playlists")
      .select(["id", "name", "share_code"])
      .where("user_id", "=", userId)
      .orderBy("created_at", "desc")
      .execute();
    const songs = await this.db
      .selectFrom("playlist_songs")
      .innerJoin("playlists", "playlists.id", "playlist_songs.playlist_id")
      .innerJoin("songs", "songs.id", "song_id")
      .select(["playlist_id", "song_id"])
      .where("user_id", "=", userId)
      .where(songIsVisible)
      .orderBy("position")
      .execute();
    const byPlaylist = Map.groupBy(songs, (row) => row.playlist_id);
    return playlists.map(({ id, name, share_code }) => ({
      _id: id,
      name,
      songs: (byPlaylist.get(id) ?? []).map((row) => row.song_id),
      shareCode: share_code,
    }));
  }

  async one(userId: string, id: string): Promise<Playlist | undefined> {
    const playlist = await this.db
      .selectFrom("playlists")
      .select(["name", "share_code"])
      .where("id", "=", id)
      .where("user_id", "=", userId)
      .executeTakeFirst();
    if (!playlist) return undefined;
    return {
      _id: id,
      name: playlist.name,
      songs: await this.songsOf(id),
      shareCode: playlist.share_code,
    };
  }

  /**
   * The playlist that was shared with this code, whoever owns it. Closed while its
   * owner is locked, like everything else of that account.
   */
  async byShareCode(code: string): Promise<SharedPlaylist | undefined> {
    const playlist = await this.db
      .selectFrom("playlists")
      .innerJoin("users", "users.id", "playlists.user_id")
      .select(["playlists.id", "playlists.name"])
      .where("share_code", "=", code)
      .where("users.locked", "=", 0)
      .executeTakeFirst();
    return playlist && { name: playlist.name, songs: await this.songsOf(playlist.id) };
  }

  /** Shares under `code`; a playlist that is shared already keeps its own. */
  async share(userId: string, id: string, code: string): Promise<void> {
    await this.db
      .updateTable("playlists")
      .set({ share_code: code })
      .where("id", "=", id)
      .where("user_id", "=", userId)
      .where("share_code", "is", null)
      .execute();
  }

  async stopSharing(userId: string, id: string): Promise<void> {
    await this.db
      .updateTable("playlists")
      .set({ share_code: null })
      .where("id", "=", id)
      .where("user_id", "=", userId)
      .execute();
  }

  private async songsOf(id: string): Promise<string[]> {
    const songs = await this.db
      .selectFrom("playlist_songs")
      .innerJoin("songs", "songs.id", "song_id")
      .select("song_id")
      .where("playlist_id", "=", id)
      .where(songIsVisible)
      .orderBy("position")
      .execute();
    return songs.map((row) => row.song_id);
  }

  /** Returns undefined when the user already has `limit` playlists. */
  async create(userId: string, name: string, limit: number): Promise<Playlist | undefined> {
    const id = randomUUID();
    const row = await this.db
      .insertInto("playlists")
      .columns(["id", "user_id", "name", "created_at"])
      .expression((eb) =>
        eb
          .selectFrom("playlists")
          .select([
            sql<string>`${id}`.as("id"),
            sql<string>`${userId}`.as("user_id"),
            sql<string>`${name}`.as("name"),
            // Later than the newest one: the list is ordered by it.
            sql<number>`max(${Date.now()}, coalesce(max(created_at), 0) + 1)`.as("created_at"),
          ])
          .where("user_id", "=", userId)
          .having((having) => having(having.fn.countAll<number>(), "<", limit)),
      )
      .returning("id")
      .executeTakeFirst();
    return row && { _id: id, name, songs: [], shareCode: null };
  }

  async rename(userId: string, id: string, name: string): Promise<void> {
    await this.db
      .updateTable("playlists")
      .set({ name })
      .where("id", "=", id)
      .where("user_id", "=", userId)
      .execute();
  }

  async remove(userId: string, id: string): Promise<void> {
    await this.db
      .deleteFrom("playlists")
      .where("id", "=", id)
      .where("user_id", "=", userId)
      .execute();
  }

  /**
   * Puts the song last, unless the playlist already has `max` songs. A song that
   * is in the playlist stays where it is.
   */
  async addSong(userId: string, id: string, songId: string, max: number): Promise<void> {
    await this.db
      .insertInto("playlist_songs")
      .columns(["playlist_id", "song_id", "position"])
      .expression((eb) =>
        eb
          .selectFrom("playlists")
          .select([
            "playlists.id",
            sql<string>`${songId}`.as("song_id"),
            sql<number>`(
              SELECT coalesce(max(position), 0) + 1 FROM playlist_songs WHERE playlist_id = ${id}
            )`.as("position"),
          ])
          .where("playlists.id", "=", id)
          .where("user_id", "=", userId)
          .where(
            sql<number>`(SELECT count(*) FROM playlist_songs WHERE playlist_id = ${id})`,
            "<",
            max,
          ),
      )
      .onConflict((conflict) => conflict.doNothing())
      .execute();
  }

  async removeSong(userId: string, id: string, songId: string): Promise<void> {
    await this.db
      .deleteFrom("playlist_songs")
      .where("song_id", "=", songId)
      .where("playlist_id", "in", (eb) =>
        eb
          .selectFrom("playlists")
          .select("playlists.id")
          .where("playlists.id", "=", id)
          .where("user_id", "=", userId),
      )
      .execute();
  }
  /**
   * Puts the song at place `to`, counted from 0; the last place when there are
   * fewer songs. Does nothing when the song is not in the playlist.
   */
  async moveSong(userId: string, id: string, songId: string, to: number): Promise<void> {
    await this.db.transaction().execute(async (trx) => {
      const rows = await trx
        .selectFrom("playlist_songs")
        .innerJoin("playlists", "playlists.id", "playlist_songs.playlist_id")
        .innerJoin("songs", "songs.id", "song_id")
        .select(["song_id", songIsVisible.as("visible")])
        .where("playlist_id", "=", id)
        .where("user_id", "=", userId)
        .orderBy("position")
        .execute();
      const songs = rows.map((row) => row.song_id);
      const others = songs.filter((song) => song !== songId);
      if (others.length === songs.length) return;
      // `to` counts the songs the app shows.
      const next = rows.filter((row) => row.visible && row.song_id !== songId)[to];
      const place = next ? others.indexOf(next.song_id) : others.length;
      const moved = others.toSpliced(place, 0, songId);
      for (const [position, song] of moved.entries()) {
        await trx
          .updateTable("playlist_songs")
          .set({ position })
          .where("playlist_id", "=", id)
          .where("song_id", "=", song)
          .execute();
      }
    });
  }
}
