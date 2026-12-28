/** Shared API DTO types (mirrors api/src — single source of truth for the UI). */

export type AnimeStatus = 'FINISHED' | 'RELEASING' | 'NOT_YET_RELEASED' | 'CANCELLED' | 'HIATUS';
export type EpisodeType = 'EPISODE' | 'OVA' | 'SPECIAL' | 'MOVIE';

export interface AnimeRecord {
  id: number;
  anilistId: number;
  anilistLinkedId: number | null;
  metadataSource: 'anilist' | 'kitsu' | 'manual';
  slug: string;
  title: string;
  description: string;
  poster: string;
  banner: string;
  genres: string[];
  releaseYear: number | null;
  status: AnimeStatus;
  createdAt: string;
  updatedAt: string;
}

export interface AniListAnime {
  anilistId: number;
  slug: string;
  title: string;
  altTitles: { romaji: string | null; english: string | null; native: string | null };
  description: string;
  poster: string;
  banner: string;
  genres: string[];
  releaseYear: number | null;
  status: AnimeStatus;
  averageScore: number | null;
  episodesPlanned: number | null;
  format: string | null;
  popularity: number | null;
}

export interface AiringScheduleItem {
  anilistId: number;
  title: string;
  slug: string;
  poster: string;
  episode: number;
  airingAt: number;
}

export interface EpisodeCatalogItem {
  externalId: string;
  episodeNumber: number;
  seasonNumber: number;
  title: string;
  airDate: string | null;
  length: number | null;
  thumbnail: string | null;
}

export interface EpisodeSummary {
  id: number;
  episodeNumber: number;
  seasonNumber: number;
  episodeType: EpisodeType;
  title: string;
  hasSource: boolean;
}

export interface ImportedAnimeDetail {
  imported: true;
  anime: AnimeRecord & {
    anilist: {
      averageScore: number | null;
      episodesPlanned: number | null;
      format: string | null;
      altTitles: { romaji: string | null; english: string | null; native: string | null };
    } | null;
  };
  episodes: EpisodeSummary[];
  episodeCount: number;
  catalogEpisodes?: EpisodeCatalogItem[];
}

export interface AniListOnlyAnimeDetail {
  imported: false;
  anime: AniListAnime;
  catalogEpisodes?: EpisodeCatalogItem[];
}

export type AnimeDetailResponse = ImportedAnimeDetail | AniListOnlyAnimeDetail;

export interface EpisodeFeedItem {
  episodeId: number;
  episodeNumber: number;
  seasonNumber: number;
  episodeType: EpisodeType;
  title: string;
  createdAt: string;
  animeId: number;
  animeSlug: string;
  animeTitle: string;
  animePoster: string;
}

export interface EpisodeWatchResponse {
  episode: {
    id: number;
    animeId: number;
    episodeNumber: number;
    seasonNumber: number;
    episodeType: EpisodeType;
    title: string;
    createdAt: string;
  };
  anime: {
    id: number;
    slug: string;
    title: string;
    poster: string;
    banner: string;
    description: string;
    genres: string[];
    releaseYear: number | null;
    status: AnimeStatus;
  };
  sources: Array<{ id: number; providerName: string; embedUrl: string }>;
  allowedEmbedHosts: string[];
  prevId: number | null;
  nextId: number | null;
  episodes: EpisodeSummary[];
}

export interface SearchResponse {
  anime: AniListAnime[];
  page: number;
  hasNextPage: boolean;
}

export interface GenreResponse {
  genre: string;
  anime: AniListAnime[];
  page: number;
  hasNextPage: boolean;
}

export interface GenresResponse {
  genres: string[];
}

// ---- admin -----------------------------------------------------------------

export interface AdminUser {
  id: number;
  email: string;
  role: string;
}

export interface AdminLoginResponse {
  token: string;
  user: AdminUser;
}

export interface AdminStats {
  animeCount: number;
  episodeCount: number;
  activeSourceCount: number;
  adminCount: number;
}

export interface AdminAnimeListItem extends AnimeRecord {
  episodeCount: number;
  sourceCount: number;
}

export interface AdminAnimeListResponse {
  anime: AdminAnimeListItem[];
  total: number;
  page: number;
  perPage: number;
  totalPages: number;
}

export interface EpisodeSourceAdmin {
  id: number;
  episodeId: number;
  providerName: string;
  embedUrl: string;
  isActive: boolean;
  createdAt: string;
}

export interface AdminAnimeDetailResponse {
  anime: AnimeRecord;
  episodes: Array<
    EpisodeSummary & {
      sources: EpisodeSourceAdmin[];
    }
  >;
}

export interface ManualAnimePayload {
  title: string;
  description: string;
  poster: string;
  banner: string;
  genres: string[];
  releaseYear: number | null;
  status: AnimeStatus;
  initialEpisodes: number;
}

export interface BulkEpisodeRangePayload {
  fromEpisode: number;
  toEpisode: number;
  seasonNumber: number;
  episodeType: string;
}

export interface BulkEpisodeResult {
  created?: number;
  imported?: number;
  updated?: number;
  skipped: number;
  total?: number;
  provider?: string;
  truncated?: boolean;
}

export interface AdminEpisodePayload {
  seasonNumber: number;
  episodeNumber: number;
  episodeType: string;
  title?: string;
}
