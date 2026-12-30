import type { Generated } from "kysely";

export type Role = "user" | "admin";

/** The tables as `migrations.ts` leaves them. Change both together. */
export interface Schema {
  users: {
    id: string;
    name: string;
    email: string;
    password_hash: string;
    image: Generated<string>;
    created_at: Generated<string>;
    role: Generated<Role>;
    /** 1 when an administrator locked the account. */
    locked: Generated<number>;
    /** In milliseconds: what was played until then is forgotten. 0 for never. */
    history_cleared_at: Generated<number>;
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
    /** In the LRC format, or empty. */
    synced_lyrics: Generated<string>;
    plays: Generated<number>;
    hidden: Generated<number>;
  };
  albums: Described & { artist_id: string };
  song_artists: { song_id: string; artist_id: string; position: number };
  song_categories: { song_id: string; category_id: string; position: number };
  album_songs: { album_id: string; song_id: string; position: number };
  favourites: { user_id: string; song_id: string; created_at: number };
  /** When the user last played a song, in milliseconds. */
  history: { user_id: string; song_id: string; played_at: number };
  playlists: {
    id: string;
    user_id: string;
    name: string;
    created_at: number;
    /** Whoever has it can read the playlist; null while it is not shared. */
    share_code: Generated<string | null>;
  };
  playlist_songs: { playlist_id: string; song_id: string; position: number };
}

interface Described {
  id: string;
  name: string;
  title: Generated<string>;
  image: string;
  /** 1 when an administrator took it out of the app. */
  hidden: Generated<number>;
}
