import { HttpError } from "../../lib/http-error.js";
import type {
  Album,
  Artist,
  CatalogRepository,
  Category,
  Song,
  SongFilter,
} from "./catalog.repository.js";

export class CatalogService {
  constructor(private readonly catalog: CatalogRepository) {}

  artists(): Promise<Artist[]> {
    return this.catalog.artists();
  }

  categories(): Promise<Category[]> {
    return this.catalog.categories();
  }

  albums(): Promise<Album[]> {
    return this.catalog.albums();
  }

  /** One page of the songs, and how many there are on all pages. */
  async songs(filter: SongFilter): Promise<{ songs: Song[]; total: number }> {
    const songs = await this.catalog.songs(filter);
    const isAll = filter.limit === undefined && !filter.offset;
    return { songs, total: isAll ? songs.length : await this.catalog.countSongs(filter.q) };
  }

  async artist(id: string): Promise<Artist> {
    const artist = await this.catalog.artist(id);
    if (!artist) throw new HttpError(404, "Artist not found");
    return artist;
  }

  songsByArtist(artistId: string): Promise<Song[]> {
    return this.catalog.songsByArtist(artistId);
  }

  songsByCategory(categoryId: string): Promise<Song[]> {
    return this.catalog.songsByCategory(categoryId);
  }

  /** Songs in the order they were asked for. Unknown ids are skipped. */
  songsByIds(ids: string[]): Promise<Song[]> {
    return this.catalog.songsByIds(ids);
  }

  async countPlay(id: string): Promise<void> {
    if (!(await this.catalog.addPlay(id))) throw new HttpError(404, "Song not found");
  }

  async requireSong(id: string): Promise<void> {
    if (!(await this.catalog.songExists(id))) throw new HttpError(404, "Song not found");
  }
}
