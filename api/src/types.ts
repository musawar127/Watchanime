/** Domain types shared across the Watchanime API. */

export type AnimeStatus =
  | 'FINISHED'
  | 'RELEASING'
  | 'NOT_YET_RELEASED'
  | 'CANCELLED'
  | 'HIATUS';

export const ANIME_STATUSES: readonly AnimeStatus[] = [
  'FINISHED',
  'RELEASING',
  'NOT_YET_RELEASED',
  'CANCELLED',
  'HIATUS',
] as const;

export type EpisodeType = 'EPISODE' | 'OVA' | 'SPECIAL' | 'MOVIE';

export const EPISODE_TYPES: readonly EpisodeType[] = ['EPISODE', 'OVA', 'SPECIAL', 'MOVIE'] as const;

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

export interface EpisodeRecord {
  id: number;
  animeId: number;
  episodeNumber: number;
  seasonNumber: number;
  episodeType: EpisodeType;
  title: string;
  createdAt: string;
}

export interface EpisodeSourceRecord {
  id: number;
  episodeId: number;
  providerName: string;
  embedUrl: string;
  isActive: boolean;
  createdAt: string;
}

export interface AdminUserRecord {
  id: number;
  email: string;
  role: string;
  createdAt: string;
}
