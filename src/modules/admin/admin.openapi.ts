import type { z } from "zod";
import { type Operation, okSchema } from "../../lib/openapi.js";
import {
  albumQuery,
  albumSchema,
  describedQuery,
  describedSchema,
  responses,
  songQuery,
  songSchema,
  statsQuery,
  statsResponse,
  userQuery,
  visibilitySchema,
} from "./admin.schemas.js";
import { uploads } from "./media.service.js";

const shared = { tag: "Administration", needsAdmin: true } as const;

interface Item {
  path: string;
  one: string;
  many: string;
  query: z.ZodObject;
  body: z.ZodType;
  response: z.ZodType;
  listResponse: z.ZodType;
  onDelete: string;
  conflict?: string;
}

function itemOperations(item: Item): Operation[] {
  const { path, one, many, query, body, response, listResponse, onDelete, conflict } = item;
  const errors = { 404: `There is no such ${one}` };
  const withId = `${path}/:id`;
  return [
    {
      ...shared,
      method: "get",
      path,
      summary: `Lists ${many}, hidden ones too`,
      query,
      response: listResponse,
    },
    {
      ...shared,
      method: "post",
      path,
      summary: `Adds one of the ${many}`,
      body,
      status: 201,
      response,
    },
    { ...shared, method: "get", path: withId, summary: `One ${one}`, response, errors },
    {
      ...shared,
      method: "put",
      path: withId,
      summary: `Replaces one ${one}`,
      body,
      response,
      errors,
    },
    {
      ...shared,
      method: "patch",
      path: withId,
      summary: `Hides one ${one} from the app, or shows it again`,
      body: visibilitySchema,
      response,
      errors,
    },
    {
      ...shared,
      method: "delete",
      path: withId,
      summary: `Deletes one ${one} for good. ${onDelete}`,
      response: okSchema,
      ...(conflict && { errors: { 409: conflict } }),
    },
  ];
}

const upload = (kind: keyof typeof uploads): Operation => ({
  ...shared,
  method: "post",
  path: `/admin/uploads/${kind}`,
  summary: `Stores one ${kind} file, sent as the body itself, of at most ${uploads[kind].maxBytes / 1024 / 1024} MB`,
  file: [...uploads[kind].types],
  status: 201,
  response: responses.upload,
  errors: {
    413: "The file is too large",
    415: "The file is of another type",
    503: "The media folder is read-only",
  },
});

const userErrors = { 404: "There is no such account" };

export const adminOperations: Operation[] = [
  {
    ...shared,
    method: "get",
    path: "/admin/me",
    summary: "Who is signed in",
    response: responses.me,
  },
  {
    ...shared,
    method: "get",
    path: "/admin/stats",
    summary: "Totals, the favourite songs and the new accounts per day",
    query: statsQuery,
    response: statsResponse,
  },
  ...itemOperations({
    path: "/admin/songs",
    one: "song",
    many: "songs",
    query: songQuery,
    body: songSchema,
    response: responses.song,
    listResponse: responses.songs,
    onDelete: "It also leaves the albums, favourites and playlists it is in",
  }),
  ...itemOperations({
    path: "/admin/artists",
    one: "artist",
    many: "artists",
    query: describedQuery,
    body: describedSchema,
    response: responses.artist,
    listResponse: responses.artists,
    onDelete: "Only when no album and no song would be left without an artist",
    conflict: "The artist still has albums, or songs of nobody else",
  }),
  ...itemOperations({
    path: "/admin/albums",
    one: "album",
    many: "albums",
    query: albumQuery,
    body: albumSchema,
    response: responses.album,
    listResponse: responses.albums,
    onDelete: "Its songs stay",
  }),
  ...itemOperations({
    path: "/admin/categories",
    one: "category",
    many: "categories",
    query: describedQuery,
    body: describedSchema,
    response: responses.category,
    listResponse: responses.categories,
    onDelete: "Its songs stay",
  }),
  upload("image"),
  upload("audio"),
  {
    ...shared,
    method: "get",
    path: "/admin/users",
    summary: "Lists accounts",
    query: userQuery,
    response: responses.users,
  },
  {
    ...shared,
    method: "get",
    path: "/admin/users/:id",
    summary: "One account",
    response: responses.user,
    errors: userErrors,
  },
  {
    ...shared,
    method: "post",
    path: "/admin/users/:id/lock",
    summary: "Signs the account out everywhere and refuses to sign it in again",
    response: responses.user,
    errors: { ...userErrors, 409: "The account is an administrator" },
  },
  {
    ...shared,
    method: "post",
    path: "/admin/users/:id/unlock",
    summary: "Lets the account sign in again",
    response: responses.user,
    errors: { ...userErrors, 409: "The account is an administrator" },
  },
];
