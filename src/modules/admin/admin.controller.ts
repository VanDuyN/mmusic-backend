import { finished } from "node:stream/promises";
import type { Request, RequestHandler } from "express";
import type { z } from "zod";
import { currentSession } from "../auth/auth.middleware.js";
import {
  albumQuery,
  albumSchema,
  describedQuery,
  describedSchema,
  idParams,
  songQuery,
  songSchema,
  statsQuery,
  userQuery,
  visibilitySchema,
} from "./admin.schemas.js";
import type { AdminCatalogService } from "./admin-catalog.service.js";
import type { AdminStatsRepository } from "./admin-stats.repository.js";
import type { AdminUsersService } from "./admin-users.service.js";
import { type MediaService, tooLarge, type UploadKind, uploads } from "./media.service.js";

export interface AdminDependencies {
  catalog: AdminCatalogService;
  users: AdminUsersService;
  stats: Pick<AdminStatsRepository, "stats">;
  media: MediaService;
}

const idOf = (req: Request) => idParams.parse(req.params).id;

/** The six things that can be done with every kind of item. */
interface Actions<Filter, Input> {
  list: (filter: Filter) => Promise<{ data: unknown[]; total: number }>;
  one: (id: string) => Promise<unknown>;
  save: (input: Input, id?: string) => Promise<unknown>;
  hide: (id: string, hidden: boolean) => Promise<void>;
  remove: (id: string) => Promise<void>;
}

function itemController<Filter, Input>(
  query: z.ZodType<Filter>,
  body: z.ZodType<Input>,
  { list, one, save, hide, remove }: Actions<Filter, Input>,
) {
  return {
    list: async (req, res) => {
      res.json({ status: true, ...(await list(query.parse(req.query))) });
    },
    one: async (req, res) => {
      res.json({ status: true, data: await one(idOf(req)) });
    },
    create: async (req, res) => {
      res.status(201).json({ status: true, data: await save(body.parse(req.body)) });
    },
    update: async (req, res) => {
      res.json({ status: true, data: await save(body.parse(req.body), idOf(req)) });
    },
    setHidden: async (req, res) => {
      const id = idOf(req);
      await hide(id, visibilitySchema.parse(req.body).hidden);
      res.json({ status: true, data: await one(id) });
    },
    remove: async (req, res) => {
      await remove(idOf(req));
      res.json({ status: true });
    },
  } satisfies Record<string, RequestHandler>;
}

export function adminController({ catalog, users, stats, media }: AdminDependencies) {
  const upload =
    (kind: UploadKind): RequestHandler =>
    async (req, res) => {
      const { maxBytes } = uploads[kind];
      try {
        if (Number(req.get("content-length") ?? 0) > maxBytes) throw tooLarge(maxBytes);
        // Keeps the connection, so that a refusal can still be answered.
        const body = req.iterator({ destroyOnReturn: false });
        const path = await media.store(kind, body);
        res.status(201).json({ status: true, data: { path } });
      } catch (error) {
        // An answer before the whole file has arrived may never be seen: the client is
        // still sending when the connection closes, or the connection stays busy.
        await finished(req.resume()).catch(() => undefined);
        throw error;
      }
    };
  const setLocked =
    (locked: boolean): RequestHandler =>
    async (req, res) => {
      res.json({ status: true, data: await users.setLocked(idOf(req), locked) });
    };

  return {
    artists: itemController(describedQuery, describedSchema, {
      list: catalog.artists,
      one: catalog.artist,
      save: (input, id) => catalog.saveArtist(input, id),
      hide: (id, hidden) => catalog.setHidden("artists", id, hidden),
      remove: (id) => catalog.removeArtist(id),
    }),
    categories: itemController(describedQuery, describedSchema, {
      list: catalog.categories,
      one: catalog.category,
      save: (input, id) => catalog.saveCategory(input, id),
      hide: (id, hidden) => catalog.setHidden("categories", id, hidden),
      remove: (id) => catalog.removeCategory(id),
    }),
    songs: itemController(songQuery, songSchema, {
      list: catalog.songs,
      one: catalog.song,
      save: (input, id) => catalog.saveSong(input, id),
      hide: (id, hidden) => catalog.setHidden("songs", id, hidden),
      remove: (id) => catalog.removeSong(id),
    }),
    albums: itemController(albumQuery, albumSchema, {
      list: catalog.albums,
      one: catalog.album,
      save: (input, id) => catalog.saveAlbum(input, id),
      hide: (id, hidden) => catalog.setHidden("albums", id, hidden),
      remove: (id) => catalog.removeAlbum(id),
    }),

    me: ((req, res) => {
      const { id, name, email, image, role } = currentSession(req).user;
      res.json({ status: true, data: { id, name, email, image, role } });
    }) satisfies RequestHandler,
    stats: (async (req, res) => {
      res.json({ status: true, data: await stats.stats(statsQuery.parse(req.query)) });
    }) satisfies RequestHandler,
    users: (async (req, res) => {
      res.json({ status: true, ...(await users.list(userQuery.parse(req.query))) });
    }) satisfies RequestHandler,
    user: (async (req, res) => {
      res.json({ status: true, data: await users.one(idOf(req)) });
    }) satisfies RequestHandler,
    lock: setLocked(true),
    unlock: setLocked(false),
    uploadImage: upload("image"),
    uploadAudio: upload("audio"),
  };
}
