# Your own music

The demo catalogue is made up and its audio is synthesised. To serve real music:

1. Put the files in the media folder: `public/`, or the folder `MEDIA_PATH`
   names. Subfolders are free to choose; the demo uses `audio/` and `images/`.
   Everything in that folder is public, so the server does not start with its
   database in there. Git tracks `public/`: use `MEDIA_PATH` for music that must
   not end up in the repository. A file that is not there is looked for in
   `public/`, so the demo files keep working.
2. Describe them in a JSON file. Start from
   [examples/catalogue.json](examples/catalogue.json).
3. Import it:

   ```sh
   npm run catalogue:import -- my-catalogue.json
   ```

   Add `--replace` to remove everything the file does not have, demo songs
   included. Removed songs also leave the favourites and playlists they were in.

The running server shows the change at the next request. An import writes the
whole file or nothing, and names everything that is wrong with it. Importing
again updates the items with the same id.

## The file

| Field | Where | Notes |
|---|---|---|
| `id` | all | Yours to choose; keep it, because favourites and playlists refer to it |
| `name` | all | Required |
| `title` | artists, categories, albums | The small line under the name |
| `image` | all | Path in the media folder. Without it the app shows a placeholder |
| `audio` | songs | Required. Path in the media folder; web addresses are not accepted |
| `lyrics` | songs | Lines separated by `\n` |
| `syncedLyrics` | songs | The same with times, so that the app follows the song: see below |
| `artistIds` | songs | At least one, the main artist first |
| `categoryIds` | songs | May be left out |
| `artistId`, `songIds` | albums | The songs in playing order |

Every id must belong to an item in the same file.

## Lyrics that follow the song

`syncedLyrics` holds the text of an LRC file: a time in front of every line,
from the start of the song. A line may have several times, and a time without
words stands for a part without singing. Tags such as `[ar: Name]` are ignored.

```
[00:12.40]First line
[00:16.00]
[00:21.35][00:58.10]Chorus
```

In JSON this is one string with `\n` between the lines. Without `lyrics`, apps
that cannot follow the song get the same words without times. Only use lyrics
you have the right to publish.

## By hand

The same can be done by hand, one item at a time, through the
[administration](ADMIN.md). Importing a file again overwrites what was edited
there for the items the file has, except whether they are hidden.

## In Docker

Mount the media folder and the file, and run the compiled command in the
container:

```sh
docker run --rm -v mmusic-data:/data -v "$PWD/my-music:/media:ro" \
  -e MEDIA_PATH=/media -e JWT_SECRET \
  mmusic-backend node dist/seed/import-cli.js /media/catalogue.json
```

Start the server with the same `-v` and `MEDIA_PATH`.
