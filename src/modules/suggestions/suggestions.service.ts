import type { FavouritesService } from "../favourites/favourites.service.js";
import type { HistoryService } from "../history/history.service.js";
import { suggest } from "./suggest.js";
import type { SuggestionsRepository } from "./suggestions.repository.js";

export class SuggestionsService {
  constructor(
    private readonly suggestions: SuggestionsRepository,
    private readonly history: HistoryService,
    private readonly favourites: FavouritesService,
  ) {}

  /** Ids of songs the user may like, the best first. */
  async list(userId: string, limit: number): Promise<string[]> {
    const { entries } = await this.history.read(userId);
    const taste = {
      played: entries.map((entry) => entry.id),
      favourites: await this.favourites.list(userId),
    };
    return suggest(await this.suggestions.candidates(), taste, limit);
  }
}
