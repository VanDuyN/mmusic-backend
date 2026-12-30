import { sql } from "kysely";

/**
 * What an administrator hid stays in the database, but nobody finds it in the
 * app. Hiding an artist also hides the albums and songs only that artist made.
 * The query around these must have the table under its own name.
 */
export const songIsVisible = sql<boolean>`(songs.hidden = 0 AND (
  SELECT coalesce(min(artists.hidden), 0)
  FROM song_artists JOIN artists ON artists.id = song_artists.artist_id
  WHERE song_artists.song_id = songs.id) = 0)`;

export const albumIsVisible = sql<boolean>`(albums.hidden = 0 AND EXISTS (
  SELECT 1 FROM artists WHERE artists.id = albums.artist_id AND artists.hidden = 0))`;
