import { randomBytes } from "node:crypto";
import { HttpError } from "../../lib/http-error.js";
import type { CatalogService } from "../catalog/catalog.service.js";
import type { Playlist, PlaylistsRepository, SharedPlaylist } from "./playlists.repository.js";
import { MAX_SONGS } from "./playlists.schemas.js";

const MAX_PLAYLISTS = 100;

/** Changing a playlist answers with the playlist as it is afterwards. */
export class PlaylistsService {
  constructor(
    private readonly playlists: PlaylistsRepository,
    private readonly catalog: CatalogService,
  ) {}

  /** The newest first. */
  list(userId: string): Promise<Playlist[]> {
    return this.playlists.all(userId);
  }

  async create(userId: string, name: string): Promise<Playlist> {
    const playlist = await this.playlists.create(userId, name, MAX_PLAYLISTS);
    if (!playlist) throw new HttpError(409, `You can have at most ${MAX_PLAYLISTS} playlists`);
    return playlist;
  }

  async rename(userId: string, id: string, name: string): Promise<Playlist> {
    await this.playlists.rename(userId, id, name);
    return this.require(userId, id);
  }

  /** Removing something absent succeeds, so a retry is harmless. */
  remove(userId: string, id: string): Promise<void> {
    return this.playlists.remove(userId, id);
  }

  async addSong(userId: string, id: string, songId: string): Promise<Playlist> {
    const playlist = await this.require(userId, id);
    if (playlist.songs.includes(songId)) return playlist;
    await this.catalog.requireSong(songId);
    await this.playlists.addSong(userId, id, songId, MAX_SONGS);
    const changed = await this.require(userId, id);
    // Not by its length: hidden songs take a place, but are not in the answer.
    if (!changed.songs.includes(songId)) {
      throw new HttpError(409, `A playlist holds at most ${MAX_SONGS} songs`);
    }
    return changed;
  }

  async removeSong(userId: string, id: string, songId: string): Promise<Playlist> {
    await this.playlists.removeSong(userId, id, songId);
    return this.require(userId, id);
  }

  async moveSong(userId: string, id: string, songId: string, to: number): Promise<Playlist> {
    await this.playlists.moveSong(userId, id, songId, to);
    return this.require(userId, id);
  }

  /** Sharing again gives the same code, so links that were sent keep working. */
  async share(userId: string, id: string): Promise<Playlist> {
    // 96 bits: the code is all that is asked for, so it cannot be guessable.
    await this.playlists.share(userId, id, randomBytes(12).toString("base64url"));
    return this.require(userId, id);
  }

  /** The links that were sent stop working for good: the next code is new. */
  async stopSharing(userId: string, id: string): Promise<Playlist> {
    await this.playlists.stopSharing(userId, id);
    return this.require(userId, id);
  }

  async shared(code: string): Promise<SharedPlaylist> {
    const playlist = await this.playlists.byShareCode(code);
    if (!playlist) throw new HttpError(404, "This playlist is not shared");
    return playlist;
  }

  private async require(userId: string, id: string): Promise<Playlist> {
    const playlist = await this.playlists.one(userId, id);
    if (!playlist) throw new HttpError(404, "Playlist not found");
    return playlist;
  }
}
