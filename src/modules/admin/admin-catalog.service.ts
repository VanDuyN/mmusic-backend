import { ZodError } from "zod";
import { HttpError } from "../../lib/http-error.js";
import type {
  AdminAlbum,
  AdminArtist,
  AdminCategory,
  AdminSong,
  AlbumFilter,
  AlbumInput,
  DescribedFilter,
  DescribedInput,
  SongFilter,
  SongInput,
} from "./admin.schemas.js";
import type { AdminCatalogRepository, Kind } from "./admin-catalog.repository.js";
import type { MediaService } from "./media.service.js";

/** Manages the catalogue. Changing an item answers with the item as it is afterwards. */
export class AdminCatalogService {
  constructor(
    private readonly catalog: AdminCatalogRepository,
    private readonly media: MediaService,
  ) {}

  artists = (filter: DescribedFilter) => this.catalog.artists(filter);
  categories = (filter: DescribedFilter) => this.catalog.categories(filter);
  songs = (filter: SongFilter) => this.catalog.songs(filter);
  albums = (filter: AlbumFilter) => this.catalog.albums(filter);

  artist = async (id: string) => found(await this.catalog.artist(id), "Artist");
  category = async (id: string) => found(await this.catalog.category(id), "Category");
  song = async (id: string) => found(await this.catalog.song(id), "Song");
  album = async (id: string) => found(await this.catalog.album(id), "Album");

  /** Creates the artist when there is no `id`; so do the other three. */
  async saveArtist(input: DescribedInput, id?: string): Promise<AdminArtist> {
    const old = id === undefined ? undefined : await this.artist(id);
    await this.requireFile("image", input.image, old?.image);
    const saved = await this.catalog.saveDescribed("artists", input, id);
    await this.discard(old?.image);
    return this.artist(found(saved, "Artist"));
  }

  async saveCategory(input: DescribedInput, id?: string): Promise<AdminCategory> {
    const old = id === undefined ? undefined : await this.category(id);
    await this.requireFile("image", input.image, old?.image);
    const saved = await this.catalog.saveDescribed("categories", input, id);
    await this.discard(old?.image);
    return this.category(found(saved, "Category"));
  }

  async saveSong(input: SongInput, id?: string): Promise<AdminSong> {
    const old = id === undefined ? undefined : await this.song(id);
    await this.requireFile("audio", input.audio, old?.audio);
    await this.requireFile("image", input.image, old?.image);
    await this.requireAll("artists", input.artistIds, "artistIds");
    await this.requireAll("categories", input.categoryIds, "categoryIds");
    const saved = await this.catalog.saveSong(input, id);
    await this.discard(old?.audio, old?.image);
    return this.song(found(saved, "Song"));
  }

  async saveAlbum(input: AlbumInput, id?: string): Promise<AdminAlbum> {
    const old = id === undefined ? undefined : await this.album(id);
    await this.requireFile("image", input.image, old?.image);
    await this.requireAll("artists", [input.artistId], "artistId");
    await this.requireAll("songs", input.songIds, "songIds");
    const saved = await this.catalog.saveAlbum(input, id);
    await this.discard(old?.image);
    return this.album(found(saved, "Album"));
  }

  async setHidden(kind: Kind, id: string, hidden: boolean): Promise<void> {
    if (!(await this.catalog.setHidden(kind, id, hidden))) throw new HttpError(404, "Not found");
  }

  /** Deleting something absent succeeds, so a retry is harmless. */
  async removeArtist(id: string): Promise<void> {
    const artist = await this.catalog.artist(id);
    const { albums, songs } = await this.catalog.removeArtist(id);
    if (albums + songs > 0) {
      throw new HttpError(
        409,
        `The artist still has ${albums} albums and ${songs} songs of nobody else: hide the artist, or change those first`,
      );
    }
    await this.discard(artist?.image);
  }

  async removeCategory(id: string): Promise<void> {
    const category = await this.catalog.category(id);
    await this.catalog.remove("categories", id);
    await this.discard(category?.image);
  }

  async removeSong(id: string): Promise<void> {
    const song = await this.catalog.song(id);
    await this.catalog.remove("songs", id);
    await this.discard(song?.audio, song?.image);
  }

  async removeAlbum(id: string): Promise<void> {
    const album = await this.catalog.album(id);
    await this.catalog.remove("albums", id);
    await this.discard(album?.image);
  }

  /** What an item had already may be missing, so that the rest of it can still be changed. */
  private async requireFile(field: string, path: string, old?: string): Promise<void> {
    if (path === "" || path === old || (await this.media.exists(path))) return;
    throw wrongField([field], `There is no file ${path}`);
  }

  private async requireAll(kind: Kind, ids: string[], field: string): Promise<void> {
    const [missing] = await this.catalog.missing(kind, ids);
    if (missing !== undefined)
      throw wrongField([field], `Nothing in ${kind} has the id ${missing}`);
  }

  /** Files are public as long as they exist, so an upload goes with the last item that has it. */
  private async discard(...paths: (string | undefined)[]): Promise<void> {
    for (const path of paths) {
      if (path && !(await this.catalog.usesFile(path))) await this.media.removeUpload(path);
    }
  }
}

function found<T>(item: T | undefined, what: string): T {
  if (item === undefined) throw new HttpError(404, `${what} not found`);
  return item;
}

/** Answered like input that a schema refuses. */
function wrongField(path: string[], message: string): ZodError {
  return new ZodError([{ code: "custom", path, message, input: undefined }]);
}
