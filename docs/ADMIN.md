# Administration

Everything below `/admin` is for a website that manages the catalogue and the
accounts. The app does not use it. All paths, requests and responses are at
`/docs` under *Administration*.

## Set up

1. Make an administrator: `npm run admin:create -- you@example.com`. It prints
   a new password, once. If somebody signed up with that email before, their
   password and sign-ins stop working; what they named the account stays.
2. Name the address of the website in `CORS_ORIGINS`, such as
   `http://localhost:5173`. Without it, browsers refuse the answers.
3. To upload files in Docker, give the server a media folder it can write to,
   such as one in the data volume: `-e MEDIA_PATH=/data/media`. The `public/`
   folder of the image is read-only, and an upload is answered with 503.

An administrator signs in with `/login` like anyone else and renews the token
with `/renewToken`. Everyone else gets 403.

## Paths

| Path | Does |
|---|---|
| `GET /admin/me` | Who is signed in |
| `GET /admin/stats` | Totals, most liked and most played songs, new accounts per day (`days`, `utcOffset`) |
| `GET /admin/songs`, `/artists`, `/albums`, `/categories` | One page: `q`, `limit`, `offset`, `sort`, `visibility`; songs also by `artistId` and `categoryId`, albums by `artistId` |
| `POST` on the same | Adds one |
| `GET`, `PUT`, `DELETE` on `/admin/songs/{id}` and so on | Reads, replaces, deletes one |
| `PATCH` on the same | `{"hidden": true}` hides it from the app |
| `POST /admin/uploads/image`, `/audio` | Stores the body as a file and answers with its `path` |
| `GET /admin/users`, `/admin/users/{id}` | Accounts: `q`, `status`, `role` |
| `POST /admin/users/{id}/lock`, `/unlock` | Signs the account out everywhere and keeps it out |

```sh
curl -X POST http://localhost:3000/admin/uploads/audio \
  -H "Authorization: Bearer $TOKEN" -H 'Content-Type: audio/mpeg' \
  --data-binary @song.mp3
```

## What to know

- **Hiding** keeps an item, and favourites and playlists with it, out of the
  app until it is shown again. Hiding an artist hides the albums and those
  songs that no visible artist takes part in. A hidden song's file can still be
  downloaded by somebody who knows its address.
- **Deleting** is for good. A song also leaves albums, favourites and
  playlists. An artist can only be deleted when no album and no song would be
  left without one.
- **Synced lyrics** (`syncedLyrics`) are the text of an LRC file, see
  [MUSIC.md](MUSIC.md#lyrics-that-follow-the-song). A `PUT` without the field
  leaves them as they are; an empty text removes them.
- **Uploads** are pictures up to 5 MB (JPEG, PNG, WebP) and sound up to 50 MB
  (MP3, M4A, Ogg, FLAC, WAV), recognised by their content. A proxy in front of
  the server must allow bodies of that size. An uploaded file is deleted with
  the last item that has it; one that was uploaded and never used stays.
- **Playlists** are private unless their owner shares them, so an administrator
  sees how many somebody has and not what is in them. Locking an account closes
  its shared playlists until it is unlocked.
- **Administrators** cannot be locked. Take the role back first:
  `npm run admin:create -- them@example.com --revoke`.
