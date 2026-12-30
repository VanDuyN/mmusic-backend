import { randomUUID } from "node:crypto";
import { constants } from "node:fs";
import { access, mkdir, open, rename, rm, stat } from "node:fs/promises";
import { join } from "node:path";
import { HttpError } from "../../lib/http-error.js";

const MB = 1024 * 1024;

/** What can be uploaded. The first bytes decide, not the name or the declared type. */
export const uploads = {
  image: {
    folder: "images/uploads",
    maxBytes: 5 * MB,
    types: ["image/jpeg", "image/png", "image/webp"],
  },
  audio: {
    folder: "audio/uploads",
    maxBytes: 50 * MB,
    types: ["audio/mpeg", "audio/mp4", "audio/ogg", "audio/flac", "audio/wav"],
  },
} as const;
export type UploadKind = keyof typeof uploads;

const PEEK = 12;

/** The files the catalogue points to. */
export class MediaService {
  /** New files go in the first folder; they are looked for in all of them. */
  constructor(private readonly folders: [string, ...string[]]) {}

  async exists(path: string): Promise<boolean> {
    for (const folder of this.folders) {
      const file = await stat(join(folder, path)).catch(() => undefined);
      if (file?.isFile()) return true;
    }
    return false;
  }

  /** Stores the file under a name of its own and returns its path. */
  async store(kind: UploadKind, body: AsyncIterable<Buffer>): Promise<string> {
    const { folder, maxBytes } = uploads[kind];
    const target = join(this.folders[0], folder);
    const name = randomUUID();
    // A name with a dot in front is never served.
    const partial = join(target, `.${name}.partial`);
    try {
      await mkdir(target, { recursive: true });
      await access(target, constants.W_OK);
    } catch {
      throw new HttpError(503, "The server cannot store files: its media folder is read-only");
    }
    try {
      const start = await write(partial, body, maxBytes);
      const extension = extensionOf(kind, start);
      if (!extension) throw new HttpError(415, `This is not a supported ${kind} file`);
      await rename(partial, join(target, `${name}.${extension}`));
      return `${folder}/${name}.${extension}`;
    } catch (error) {
      await rm(partial, { force: true });
      throw error;
    }
  }

  /** Leaves files alone that somebody put in the media folder by hand. */
  async removeUpload(path: string): Promise<void> {
    const isUpload = Object.values(uploads).some(({ folder }) =>
      new RegExp(`^${folder}/[0-9a-f-]{36}\\.\\w+$`).test(path),
    );
    if (isUpload) await rm(join(this.folders[0], path), { force: true });
  }
}

/** Returns the first bytes. */
async function write(path: string, body: AsyncIterable<Buffer>, maxBytes: number): Promise<Buffer> {
  const file = await open(path, "wx");
  try {
    let size = 0;
    let start = Buffer.alloc(0);
    for await (const chunk of body) {
      size += chunk.length;
      if (size > maxBytes) throw tooLarge(maxBytes);
      if (start.length < PEEK) start = Buffer.concat([start, chunk]).subarray(0, PEEK);
      await file.writeFile(chunk);
    }
    return start;
  } finally {
    await file.close();
  }
}

export function tooLarge(maxBytes: number): HttpError {
  return new HttpError(413, `The file is larger than ${maxBytes / MB} MB`);
}

function extensionOf(kind: UploadKind, start: Buffer): string | undefined {
  const text = start.toString("latin1");
  const riff = text.startsWith("RIFF") ? text.slice(8, 12) : "";
  if (kind === "image") {
    if (text.startsWith("\xff\xd8\xff")) return "jpg";
    if (text.startsWith("\x89PNG\r\n\x1a\n")) return "png";
    return riff === "WEBP" ? "webp" : undefined;
  }
  if (text.startsWith("ID3")) return "mp3";
  // An MPEG frame of layer III, for files without a tag.
  if (start[0] === 0xff && ((start[1] ?? 0) & 0xe6) === 0xe2) return "mp3";
  if (text.slice(4, 8) === "ftyp") return "m4a";
  if (text.startsWith("OggS")) return "ogg";
  if (text.startsWith("fLaC")) return "flac";
  return riff === "WAVE" ? "wav" : undefined;
}
