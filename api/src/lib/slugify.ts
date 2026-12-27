/**
 * URL-friendly slug generation for anime titles.
 *
 * The SAME function is used everywhere a slug is produced — AniList mapping,
 * admin import, and the "not imported" title fallback — so `/anime/:slug`
 * links stay stable before and after an anime is imported into D1.
 */

export function slugify(input: string, fallback = 'anime'): string {
  const slug = (input ?? '')
    .normalize('NFKD')
    // Strip combining diacritical marks left behind by NFKD decomposition.
    .replace(/[\u0300-\u036f]/g, '')
    .toLowerCase()
    // Apostrophes and quotes must not turn into hyphens ("kamisama's" -> "kamisamas").
    .replace(/['’`"“”]/g, '')
    .replace(/[^a-z0-9]+/g, '-')
    .replace(/^-+|-+$/g, '')
    .replace(/-{2,}/g, '-')
    .slice(0, 80)
    .replace(/^-+|-+$/g, '');
  return slug.length > 0 ? slug : fallback;
}
