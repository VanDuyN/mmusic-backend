import { spawnSync } from "node:child_process";
import { mkdirSync, writeFileSync } from "node:fs";
import { dirname, join } from "node:path";
import { albums, artists, categories, mediaPaths, songs } from "../src/seed/catalog.js";
import { drawCover } from "./media/covers.js";
import { renderTrack, SAMPLE_RATE } from "./media/synth.js";

/** Rebuilds everything under public/. Needs ffmpeg on the PATH for the mp3 encoding. */
const root = join(import.meta.dirname, "..", "public");

function write(path: string, data: Buffer): void {
  const file = join(root, path);
  mkdirSync(dirname(file), { recursive: true });
  writeFileSync(file, data);
}

write(mediaPaths.avatar, drawCover("avatar", "portrait", 256));
for (const { id } of artists) write(mediaPaths.artist(id), drawCover(id, "portrait"));
for (const { id } of albums) write(mediaPaths.album(id), drawCover(id, "hills"));
for (const { id } of categories) write(mediaPaths.category(id), drawCover(id, "stripes"));

songs.forEach((song, index) => {
  write(mediaPaths.song(song.id), drawCover(song.id, "rings"));

  const file = join(root, mediaPaths.audio(song.id));
  mkdirSync(dirname(file), { recursive: true });
  const seconds = 28 + (index % 5) * 3;
  const pcm = ["-f", "s16le", "-ar", String(SAMPLE_RATE), "-ac", "1", "-i", "pipe:0"];
  const mp3 = ["-codec:a", "libmp3lame", "-b:a", "48k", "-metadata", `title=${song.name}`];
  const result = spawnSync("ffmpeg", ["-loglevel", "error", "-y", ...pcm, ...mp3, file], {
    input: renderTrack(song.tone, seconds),
  });
  if (result.error) throw new Error(`Could not run ffmpeg: ${result.error.message}`);
  if (result.status !== 0) throw new Error(`ffmpeg failed: ${result.stderr}`);
});

console.log(`Wrote media for ${songs.length} songs to ${root}`);
