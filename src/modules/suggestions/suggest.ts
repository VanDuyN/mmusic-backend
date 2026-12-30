/** What the choice looks at. */
export interface Candidate {
  id: string;
  artistIds: string[];
  categoryIds: string[];
  /** How often everybody together listened to it. */
  plays: number;
}

export interface Taste {
  /** Ids of the songs somebody played, the latest first. */
  played: string[];
  favourites: string[];
}

/** An artist somebody likes says more about a song than its category. */
const ARTIST_POINTS = 2;
const CATEGORY_POINTS = 1;

/**
 * Chooses `limit` of the `songs`, the best first. docs/ARCHITECTURE.md explains
 * the rule in words; change both together.
 */
export function suggest(songs: Candidate[], taste: Taste, limit: number): string[] {
  const weights = weigh(taste);
  const artists = new Map<string, number>();
  const categories = new Map<string, number>();
  for (const song of songs) {
    const weight = weights.get(song.id);
    if (weight === undefined) continue;
    for (const id of song.artistIds) add(artists, id, weight);
    for (const id of song.categoryIds) add(categories, id, weight);
  }
  // As a part of the strongest one, so that both kinds are on the same scale.
  const topArtist = most(artists.values()) || 1;
  const topCategory = most(categories.values()) || 1;
  const pointsOf = (song: Candidate) =>
    (ARTIST_POINTS * most(song.artistIds.map((id) => artists.get(id) ?? 0))) / topArtist +
    (CATEGORY_POINTS * most(song.categoryIds.map((id) => categories.get(id) ?? 0))) / topCategory;

  // The sort keeps the order of the catalogue where the plays are equal.
  const unknown = songs
    .filter((song) => !weights.has(song.id))
    .sort((a, b) => b.plays - a.plays)
    .map((song) => ({ song, points: pointsOf(song) }));
  const chosen = takeVaried(unknown, limit);
  if (chosen.length === limit) return chosen;

  // A small catalogue has too few new songs: go on with what was not played for
  // longest. Favourites that are not in the history come before those.
  const exists = new Set(songs.map((song) => song.id));
  const played = new Set(taste.played);
  const known = [
    ...taste.favourites.filter((id) => !played.has(id)),
    ...taste.played.toReversed(),
  ].filter((id) => exists.has(id));
  return [...chosen, ...known].slice(0, limit);
}

/**
 * From 1 for the song played last down to almost 0 for the oldest one; a
 * favourite counts as much as the song played last, on top of that.
 */
function weigh({ played, favourites }: Taste): Map<string, number> {
  const weights = new Map<string, number>();
  for (const [i, id] of played.entries()) add(weights, id, (played.length - i) / played.length);
  for (const id of favourites) add(weights, id, 1);
  return weights;
}

/**
 * The most points first, but each song chosen of an artist halves the points of
 * the next one, so that one artist does not fill the whole list.
 */
function takeVaried(ranked: { song: Candidate; points: number }[], limit: number): string[] {
  const left = [...ranked];
  const chosen: string[] = [];
  const timesChosen = new Map<string, number>();
  const now = ({ song, points }: { song: Candidate; points: number }) =>
    points / 2 ** most(song.artistIds.map((id) => timesChosen.get(id) ?? 0));
  while (chosen.length < limit && left.length > 0) {
    let best = 0;
    let bestPoints = -1;
    for (const [i, entry] of left.entries()) {
      const points = now(entry);
      if (points > bestPoints) [best, bestPoints] = [i, points];
    }
    const [next] = left.splice(best, 1);
    if (!next) break;
    chosen.push(next.song.id);
    for (const id of next.song.artistIds) add(timesChosen, id, 1);
  }
  return chosen;
}

function add(sums: Map<string, number>, id: string, amount: number): void {
  sums.set(id, (sums.get(id) ?? 0) + amount);
}

/** 0 without any values. */
function most(values: Iterable<number>): number {
  let result = 0;
  for (const value of values) if (value > result) result = value;
  return result;
}
