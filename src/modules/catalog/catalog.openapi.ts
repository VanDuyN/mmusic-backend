import { type Operation, okSchema } from "../../lib/openapi.js";
import {
  albumsResponse,
  artistResponse,
  artistsResponse,
  idBodySchema,
  idsBodySchema,
  songsPageResponse,
  songsQuerySchema,
  songsResponse,
} from "./catalog.schemas.js";

const tag = "Catalogue";

export const catalogOperations: Operation[] = [
  {
    method: "get",
    path: "/getAllArist",
    tag,
    summary: "All artists",
    response: artistsResponse,
  },
  {
    method: "get",
    path: "/getAllCategory",
    tag,
    summary: "All categories",
    response: artistsResponse,
  },
  { method: "get", path: "/getAllAlbum", tag, summary: "All albums", response: albumsResponse },
  {
    method: "get",
    path: "/getAllSong",
    tag,
    summary: "All songs, or a page of them, or those that match a text",
    query: songsQuerySchema,
    response: songsPageResponse,
  },
  {
    method: "post",
    path: "/getArtistById",
    tag,
    summary: "One artist",
    body: idBodySchema,
    response: artistResponse,
    errors: { 404: "There is no such artist" },
  },
  {
    method: "post",
    path: "/getSongByIdArtist",
    tag,
    summary: "Songs of an artist",
    body: idBodySchema,
    response: songsResponse,
  },
  {
    method: "post",
    path: "/getSongByIdCategory",
    tag,
    summary: "Songs in a category",
    body: idBodySchema,
    response: songsResponse,
  },
  {
    method: "post",
    path: "/getSongByIds",
    tag,
    summary: "Songs by id, in the order asked for; unknown ids are skipped",
    body: idsBodySchema,
    response: songsResponse,
  },
  {
    method: "post",
    path: "/countPlay",
    tag,
    summary: "Count that a song was listened to; needs no account",
    body: idBodySchema,
    response: okSchema,
    errors: { 404: "There is no such song" },
  },
];
