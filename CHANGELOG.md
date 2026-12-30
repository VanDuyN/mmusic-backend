# Changelog

## Unreleased

### Added

- Songs can have `syncedLyrics`, with the time of each line in the LRC format.
  Songs that have only those still answer with the plain words in `lirics`.
- `/renewToken` prolongs a sign-in, so that people who use the app do not have to
  log in every week.
- Answers are compressed: the list of 5,000 songs with lyrics goes from 7 MB to
  about 1.2 MB.
- `/getAllSong` takes `limit`, `offset` and `q`, and answers with `total`. The
  words of `q` may be spread over the names of the song and its artist, and names
  that start with it come first. Words after the first 8 different ones are
  ignored, so that a search stays cheap.
- `/deleteAccount` removes an account and everything it owns, after asking for
  the password.
- `/moveSongInPlaylist` changes the order of a playlist.
- `/sharePlaylist`, `/stopSharingPlaylist` and `/getSharedPlaylist` share a playlist
  under a code that can be taken back; playlists come with their `shareCode`. The
  pages `/s/songs/<id>` and `/s/playlists/<code>` are what a shared link opens.
- `/getSuggestedSongs` suggests songs by the artists and categories of the history
  and the favourites. docs/ARCHITECTURE.md explains the rule.
- `/syncHistory` merges the songs played on a device into the history of the
  account, and answers with the last 50 played on any device.
- `/countPlay` counts that a song was listened to, and albums come with `plays`.
- `/admin/…` manages songs, artists, albums, categories, uploads and accounts, and
  answers with figures. `npm run admin:create` makes an administrator, always
  with a new password.
- Items can be hidden from the app without deleting them, and accounts locked.
- `npm run password:reset` gives an account a new random password.
- `npm run database:backup` copies the database while the server is running.

### Fixed

- The server refuses to start with its database inside the media folder, where
  anyone could download it, and `database:backup` does not write there.
- An upgrade of the database that is interrupted leaves it as it was. Before,
  the server could refuse to start afterwards.
- Removing songs with `catalogue:import --replace` no longer reads every
  favourite and playlist for each song.
- When another process keeps the database locked, the answer is 503 after a
  second, not 500 after five during which nobody was served.
- Stopping the server lets requests in progress finish.
- With `MEDIA_PATH` set, new accounts have their picture again.
- `catalogue:import` accepts files the server finds in `public/` when
  `MEDIA_PATH` is set, and refuses hidden files, which are never served.
- Two songs added at the same moment cannot exceed the limit of a playlist.
- Something removed while a request uses it gives 404 instead of 500.
- Malformed requests and the documentation count towards `API_LIMIT`, and a
  proxy without `TRUST_PROXY_HOPS` is reported in the log.
- A failed `/health` is logged.
- A failed request for a file is answered as JSON and not cached.
- `JWT_EXPIRES_IN=0d` and a `MEDIA_PATH` that does not exist stop the server at
  start.
- Searching for accents alone finds nothing instead of everything.
- The oldest supported Node is 22.16, not 22.13.

## 1.0.0 (2026-12-30)

The first version, written for the MMusic app.

### Added

- Accounts with hashed passwords, signed tokens that can be revoked, rename and
  password change, and limits on sign-ups and failed sign-ins.
- Catalogue, favourites and playlists.
- Demo catalogue with generated images and synthesised audio.
- `catalogue:import`, to load your own music from a JSON file.
- API reference generated from the request schemas, at `/docs`.
- Structured logs with request ids, `/health`, graceful shutdown, Dockerfile, CI.

### Structure

- Modules layered as route, controller, service and repository, checked by a
  test.
- Kysely on Node's own SQLite, with versioned migrations.
