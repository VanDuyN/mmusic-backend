import type { History, HistoryRepository } from "./history.repository.js";
import { MAX_HISTORY } from "./history.schemas.js";

export class HistoryService {
  constructor(private readonly history: HistoryRepository) {}

  /**
   * Takes over what a device knows and answers with the history of all devices.
   * Every device can send all it has each time, so nothing played offline is lost.
   */
  async sync(userId: string, { entries, clearedAt }: History): Promise<History> {
    // The clock of a device may be ahead: its songs would stay on top, and what
    // it cleared would take songs along that are played later.
    const now = Date.now();
    const known = entries.map(({ id, playedAt }) => ({ id, playedAt: Math.min(playedAt, now) }));
    await this.history.merge(
      userId,
      { entries: known, clearedAt: Math.min(clearedAt, now) },
      MAX_HISTORY,
    );
    return this.read(userId);
  }

  read(userId: string): Promise<History> {
    return this.history.read(userId);
  }
}
