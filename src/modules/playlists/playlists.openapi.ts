import { type Operation, okSchema } from "../../lib/openapi.js";
import { emailBodySchema } from "../auth/auth.schemas.js";
import {
  createPlaylistSchema,
  movePlaylistSongSchema,
  playlistBodySchema,
  playlistResponse,
  playlistSongSchema,
  playlistsResponse,
  renamePlaylistSchema,
  sharedPlaylistResponse,
  sharedPlaylistSchema,
} from "./playlists.schemas.js";

const shared = { method: "post", tag: "Playlists", needsAuth: true } as const;
const notFound = "The caller has no such playlist";

export const playlistsOperations: Operation[] = [
  {
    ...shared,
    path: "/getAllPlaylist",
    summary: "The caller's playlists, the newest first",
    body: emailBodySchema,
    response: playlistsResponse,
  },
  {
    ...shared,
    path: "/createPlaylist",
    summary: "Make an empty playlist",
    body: createPlaylistSchema,
    status: 201,
    response: playlistResponse,
    errors: { 409: "The caller has as many playlists as allowed" },
  },
  {
    ...shared,
    path: "/renamePlaylist",
    summary: "Change the name",
    body: renamePlaylistSchema,
    response: playlistResponse,
    errors: { 404: notFound },
  },
  {
    ...shared,
    path: "/addSongToPlaylist",
    summary: "Put a song last; changes nothing when it is in the playlist",
    body: playlistSongSchema,
    response: playlistResponse,
    errors: { 404: `${notFound}, or there is no such song`, 409: "The playlist is full" },
  },
  {
    ...shared,
    path: "/removeSongFromPlaylist",
    summary: "Take a song out; changes nothing when it is not in the playlist",
    body: playlistSongSchema,
    response: playlistResponse,
    errors: { 404: notFound },
  },
  {
    ...shared,
    path: "/moveSongInPlaylist",
    summary: "Move a song to another place; changes nothing when it is not in the playlist",
    body: movePlaylistSongSchema,
    response: playlistResponse,
    errors: { 404: notFound },
  },
  {
    ...shared,
    path: "/sharePlaylist",
    summary: "Give the playlist a share code; a shared one keeps the code it has",
    body: playlistBodySchema,
    response: playlistResponse,
    errors: { 404: notFound },
  },
  {
    ...shared,
    path: "/stopSharingPlaylist",
    summary: "Take the share code back; does nothing when there is none",
    body: playlistBodySchema,
    response: playlistResponse,
    errors: { 404: notFound },
  },
  {
    method: "post",
    tag: "Playlists",
    path: "/getSharedPlaylist",
    summary: "The name and the songs of a shared playlist, without an account",
    body: sharedPlaylistSchema,
    response: sharedPlaylistResponse,
    errors: { 404: "No playlist is shared with this code" },
  },
  {
    ...shared,
    path: "/deletePlaylist",
    summary: "Delete a playlist, not its songs; does nothing when there is none",
    body: playlistBodySchema,
    response: okSchema,
  },
];
