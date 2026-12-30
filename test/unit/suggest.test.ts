import { describe, expect, it } from "vitest";
import { type Candidate, suggest } from "../../src/modules/suggestions/suggest.js";

/** "id artists categories plays", with several artists written as "an+binh". */
const songs = (...rows: string[]): Candidate[] =>
  rows.map((row) => {
    const [id = "", artists = "", categories = "", plays = "0"] = row.split(" ");
    return {
      id,
      artistIds: artists.split("+"),
      categoryIds: categories.split("+"),
      plays: Number(plays),
    };
  });
const nothing = { played: [], favourites: [] };

describe("suggest", () => {
  it("offers the most played songs to somebody it knows nothing about", () => {
    const all = songs("a an pop 1", "b binh pop 5", "c chi rock 5", "d dung rock 9");
    expect(suggest(all, nothing, 3)).toEqual(["d", "b", "c"]);
  });

  it("puts the same artist before the same category, and both before the rest", () => {
    const all = songs("heard an pop", "other x rock 99", "category binh pop", "artist an rock");
    const taste = { played: ["heard"], favourites: [] };
    expect(suggest(all, taste, 3)).toEqual(["artist", "category", "other"]);
  });

  it("gives more weight to what was played last", () => {
    const all = songs("old an x", "new binh y", "by-an an z 9", "by-binh binh z");
    expect(suggest(all, { played: ["new", "old"], favourites: [] }, 2)).toEqual([
      "by-binh",
      "by-an",
    ]);
  });

  it("counts a favourite like the song played last", () => {
    const all = songs("old an x", "new binh y", "by-an an z", "by-binh binh z 9");
    const taste = { played: ["new", "old"], favourites: ["old"] };
    expect(suggest(all, taste, 2)).toEqual(["by-an", "by-binh"]);
  });

  it("does not let one artist fill the list", () => {
    const all = songs("heard an pop", "an1 an x 3", "an2 an x 2", "an3 an x 1", "b binh pop");
    const taste = { played: ["heard"], favourites: [] };
    // 2 points, then 1 for the category, and 2 halved, which has fewer plays.
    expect(suggest(all, taste, 4)).toEqual(["an1", "an2", "b", "an3"]);
  });

  it("does not prefer a song for having many artists", () => {
    const all = songs("h1 an x", "h2 binh x", "duet an+binh y", "solo an y 5");
    expect(suggest(all, { played: ["h1", "h2"], favourites: [] }, 1)).toEqual(["solo"]);
  });

  it("fills up with known songs when there are too few new ones, the last heard at the end", () => {
    const all = songs("a an pop", "b an pop", "c an pop", "new an pop");
    const taste = { played: ["a", "b", "gone"], favourites: ["c", "a"] };
    expect(suggest(all, taste, 10)).toEqual(["new", "c", "b", "a"]);
  });

  it("copes with no songs, and with songs without artist or category", () => {
    expect(suggest([], nothing, 5)).toEqual([]);
    const bare = [{ id: "a", artistIds: [], categoryIds: [], plays: 0 }];
    expect(suggest(bare, { played: ["x"], favourites: ["y"] }, 5)).toEqual(["a"]);
  });
});
