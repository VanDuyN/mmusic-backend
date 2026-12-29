import type { CatalogService } from "../catalog/catalog.service.js";
import type { FavouritesRepository } from "./favourites.repository.js";

export class FavouritesService {
  constructor(
    private readonly favourites: FavouritesRepository,
    private readonly catalog: CatalogService,
  ) {}

  /** Song ids, most recently added first. */
  list(userId: string): Promise<string[]> {
    return this.favourites.songIds(userId);
  }

  has(userId: string, songId: string): Promise<boolean> {
    return this.favourites.has(userId, songId);
  }

  /** Adding twice succeeds, so a retry is harmless. */
  async add(userId: string, songId: string): Promise<void> {
    await this.catalog.requireSong(songId);
    await this.favourites.add(userId, songId);
  }

  /** Removing something absent succeeds, for the same reason. */
  remove(userId: string, songId: string): Promise<void> {
    return this.favourites.remove(userId, songId);
  }
}
