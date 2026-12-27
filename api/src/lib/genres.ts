/** AniList genre enum (documented, stable set) + slug helpers. */

export const ANILIST_GENRES = [
  'Action',
  'Adventure',
  'Comedy',
  'Drama',
  'Ecchi',
  'Fantasy',
  'Horror',
  'Mahou Shoujo',
  'Mecha',
  'Music',
  'Mystery',
  'Psychological',
  'Romance',
  'Sci-Fi',
  'Slice of Life',
  'Sports',
  'Supernatural',
  'Thriller',
] as const;

export type AniListGenre = (typeof ANILIST_GENRES)[number];

export function genreSlug(genre: string): string {
  return genre
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, '-')
    .replace(/^-+|-+$/g, '');
}

export function genreBySlug(slug: string): AniListGenre | null {
  const normalized = slug.trim().toLowerCase();
  if (!/^[a-z0-9-]{1,40}$/.test(normalized)) return null;
  return ANILIST_GENRES.find((genre) => genreSlug(genre) === normalized) ?? null;
}
