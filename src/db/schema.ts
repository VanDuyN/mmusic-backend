import type { Generated } from "kysely";

/** The tables as `migrations.ts` leaves them. Change both together. */
export interface Schema {
  users: {
    id: string;
    name: string;
    email: string;
    password_hash: string;
    image: Generated<string>;
    created_at: Generated<string>;
  };
  /** `expires_at` is in milliseconds. */
  sessions: { id: string; user_id: string; expires_at: number };
  artists: Described;
  categories: Described;
  songs: {
    id: string;
    name: string;
    audio: string;
    image: string;
    lyrics: Generated<string>;
    plays: Generated<number>;
  };
  albums: Described & { artist_id: string };
  song_artists: { song_id: string; artist_id: string; position: number };
  song_categories: { song_id: string; category_id: string; position: number };
  album_songs: { album_id: string; song_id: string; position: number };
  favourites: { user_id: string; song_id: string; created_at: number };
  playlists: { id: string; user_id: string; name: string; created_at: number };
  playlist_songs: { playlist_id: string; song_id: string; position: number };
}

interface Described {
  id: string;
  name: string;
  title: Generated<string>;
  image: string;
}
