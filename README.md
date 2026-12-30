# mmusic-backend

[![CI](https://github.com/VanDuyN/mmusic-backend/actions/workflows/ci.yml/badge.svg)](https://github.com/VanDuyN/mmusic-backend/actions/workflows/ci.yml)

The REST API behind [MMusic](https://github.com/VanDuyN/MMusic), a Flutter music
app. TypeScript, Express 5 and SQLite, with a demo catalogue so that the app has
something to play a minute after cloning.

## Run it

Node 22.16 or newer. No database server and no compiler needed.

```sh
npm ci
cp .env.example .env
npm run dev
```

- API: `http://localhost:3000`
- Interactive reference: `http://localhost:3000/docs`

The first start creates `data/mmusic.db`, fills it with the demo catalogue and
adds a demo account: see `DEMO_EMAIL` and `DEMO_PASSWORD` in `.env`. Without a
`.env` the server runs too, but there is no demo account; create the file and run
`npm run seed` to add it later.

Then start the app. In its folder:

```sh
flutter run
```

An Android emulator reaches the backend at `10.0.2.2:3000`, which is the app's
default. For a phone, the app's README explains how to set the address.

## What it does

- **Accounts**: sign up, sign in, rename, change password, sign out. Passwords
  are hashed. A token stops working at sign-out, and a password change signs
  the other devices out.
- **Catalogue**: artists, categories, albums and songs with lyrics, also
  with the time of each line; the songs of an artist, of a category, or of a list
  of ids.
- **Favourites and playlists**: for the signed-in user only.
- **Listening history**: the last 50 songs, merged from all devices of a user.
- **Suggestions** from the artists and categories a user listens to, by a rule that
  [fits in a few lines](docs/ARCHITECTURE.md#suggestions).
- **Sharing**: a link to a song or a playlist, which the owner can take back. It
  opens a small page that hands over to the app.
- **Media**: images and audio as static files, with range requests, so a player
  can seek.
- **Your own music**: [import it from a JSON file](docs/MUSIC.md).
- **Administration**: manage the catalogue, upload files, lock accounts and see
  figures over [`/admin`](docs/ADMIN.md), for a website of its own.
- **Limits**: failed sign-ins, sign-ups and requests per address.
- **Operations**: `/health`, one JSON log line per request with an id the client
  also gets, graceful shutdown, versioned migrations.

The demo songs are synthesised by `scripts/generate-media.ts` and the artists do
not exist, so nothing here belongs to anyone else.

## API

Every path, request and response is described at `/docs` (as data:
`/openapi.json`). The description is generated from the schemas that validate
the requests, so it does not drift from the code.

| Group | Paths |
|---|---|
| Account | `/register` `/login` `/renewToken` `/logout` `/getDataUser` `/updateName` `/changePassword` `/deleteAccount` |
| Catalogue | `/getAllArist` `/getAllSong` `/getAllCategory` `/getAllAlbum` `/getArtistById` `/getSongByIdArtist` `/getSongByIdCategory` `/getSongByIds` `/countPlay` |
| Favourites | `/checkFavourite` `/addFavourite` `/deleteFavourite` `/getAllFavourite` |
| History | `/syncHistory` |
| Suggestions | `/getSuggestedSongs` |
| Playlists | `/getAllPlaylist` `/createPlaylist` `/renamePlaylist` `/addSongToPlaylist` `/removeSongFromPlaylist` `/moveSongInPlaylist` `/deletePlaylist` `/sharePlaylist` `/stopSharingPlaylist` `/getSharedPlaylist` |
| Administration | `/admin/…`, see [docs/ADMIN.md](docs/ADMIN.md) |

`/s/songs/<id>` and `/s/playlists/<code>` are web pages for people, not part of
the API; see [Sharing](docs/ARCHITECTURE.md#sharing).

Listening needs no account, so neither does `/countPlay`: the numbers rank
albums, they are not proof of how many people listened.

The app existed before this backend, so the paths keep its names, misspellings
included (`/getAllArist`, `lirics`). The four `/getAll…` paths of the catalogue
are `GET`; everything else outside `/admin` is `POST` with a JSON body.

```sh
curl http://localhost:3000/getAllSong

curl -X POST http://localhost:3000/getAllFavourite \
  -H "Authorization: Bearer $TOKEN" -H 'Content-Type: application/json' \
  -d '{"email":"demo@mmusic.test"}'
```

`/getAllSong` returns every song. It also takes `limit` and `offset` for one
page, and `q` for a search: every word has to be in the name of the song or its
artist, ignoring case and accents, and names that start with the text come
first. Only the first 8 different words count. The app searches this way, page by page. `total` counts the songs on all
pages:

```sh
curl 'http://localhost:3000/getAllSong?q=duong%20ve&limit=20&offset=0'
```

A failure has the real HTTP status and one shape:
`{ "status": false, "success": "what went wrong" }`.

## Configuration

Environment variables, or a `.env` file; [.env.example](.env.example) explains
each one. They are checked at start, and a wrong value stops the server with a
message. With `NODE_ENV=production`, `JWT_SECRET` (32 characters or more) is
required, and the demo account is never created.

## Docker

```sh
docker build -t mmusic-backend .
export JWT_SECRET=$(openssl rand -hex 32)   # keep it: a new one signs everyone out
docker run -p 3000:3000 -v mmusic-data:/data \
  -e JWT_SECRET -e SEED_ON_START=true mmusic-backend
```

The server speaks plain HTTP. In production, put it behind a proxy that adds
HTTPS (a release build of the app refuses anything else) and set
`TRUST_PROXY_HOPS`.

## An administrator

```sh
npm run admin:create -- you@example.com
docker exec <container> node dist/create-admin-cli.js you@example.com
```

It prints a random password, once. An account that already has this email gets
the new password as well and is signed out everywhere: sign-up does not check
who owns an address, so somebody else may have made it. `--revoke` takes the
role back. There is no other way to get it: no
request to the API makes an administrator.

## A forgotten password

The server sends no email, so nobody can reset a password on their own. The
person who runs the server can, also while it is running:

```sh
npm run password:reset -- user@example.com
docker exec <container> node dist/reset-password-cli.js user@example.com
```

It prints a random password to pass on, and signs the account out everywhere.
Make sure that whoever asks really owns the account: the server cannot tell.

## Backup

Accounts and the catalogue are in one SQLite file; uploaded pictures and songs
are in the media folder, so copy that as well. This copies the database into
a new file while the server keeps running, and checks the copy:

```sh
npm run database:backup -- backups/2026-12-30.db
docker exec <container> node dist/db/backup-cli.js /data/backups/2026-12-30.db
```

The second line is for Docker, and leaves the copy in the volume. The copy holds
email addresses and password hashes: keep it private, and move it to another
disk. To restore, stop the server, remove `mmusic.db-wal` and
`mmusic.db-shm`, put the copy in place of `mmusic.db` and start again.

## Code

```
src/
  modules/      auth, catalog, favourites, history, playlists,
                suggestions, admin; each with its routes, controller,
                service, repository and schemas. share-pages: the
                web pages behind shared links
  db/           schema and migrations
  middleware/   errors, request log, limits
  seed/         demo catalogue and import
  app.ts        puts it together
test/           over HTTP, plus services and repositories on their own
```

Requests go route → controller → service → repository. The rules, the options
that were compared and the steps for a new feature are in
[docs/ARCHITECTURE.md](docs/ARCHITECTURE.md); a test fails when an import breaks
the rules.

| Command | Does |
|---|---|
| `npm run dev` | Server that restarts on changes |
| `npm test` | All tests |
| `npm run test:coverage` | All tests, and which lines they run. Fails under the limits in `vitest.config.ts` |
| `npm run lint`, `npm run typecheck` | Biome, TypeScript |
| `npm run build`, `npm start` | Compile and run without development tools |
| `npm run admin:create -- <email>` | Make an administrator |
| `npm run seed` | Write the demo catalogue again |
| `npm run catalogue:import -- file.json` | Load your own |

CI runs lint, types, tests and build, then builds the Docker image and starts it.

## Not implemented

- Email verification and password reset. Both need a mail service; anyone can
  sign up with an address that is not theirs.
- More than one server process on the same database: the request limits are
  counted in memory.

The full list, with reasons, is in [docs/ROADMAP.md](docs/ROADMAP.md)
(Vietnamese).

## Troubleshooting

| What you see | What to do |
|---|---|
| `EADDRINUSE` | Port 3000 is taken: `PORT=3001 npm run dev`, and give the app the same address |
| Everyone is signed out after a restart | Set `JWT_SECRET`; without it every start makes a new one |
| The app finds no server from a phone | Same Wi-Fi, the computer's address instead of `localhost`, and port 3000 open in its firewall |
| The song list is empty | `npm run seed`. In production nothing is loaded unless `SEED_ON_START=true` |
| `429` while testing | Raise `API_LIMIT`, `LOGIN_FAILURE_LIMIT` or `REGISTER_LIMIT` in `.env` |
| Start again from nothing | Stop the server and delete the `data` folder |
